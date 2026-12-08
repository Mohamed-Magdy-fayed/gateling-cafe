import { createSign } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getSessionFromCookie } from "@/auth/core/session";

/** QZ Tray sends a short hash to sign; anything much larger is not a QZ request. */
const MAX_REQUEST_LENGTH = 4096;

/**
 * Signs QZ Tray messages with the private key held on the server (QZ's
 * preferred method), so the key never ships to the browser. Signed-in staff
 * only: an open endpoint would sign print jobs for anyone.
 * The client sets `qz.security.setSignatureAlgorithm("SHA512")` to match.
 */
export async function POST(request: Request) {
    const session = await getSessionFromCookie(await cookies());
    if (!session) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const privateKey = process.env.QZ_PRIVATE_KEY;
    if (!privateKey) {
        return NextResponse.json(
            { error: "QZ_PRIVATE_KEY is not configured" },
            { status: 503 },
        );
    }

    const toSign = await request.text();
    if (!toSign || toSign.length > MAX_REQUEST_LENGTH) {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    try {
        const signer = createSign("SHA512");
        signer.update(toSign);
        signer.end();
        // Env stores may keep the PEM on one line with literal "\n".
        const signature = signer.sign(privateKey.replace(/\\n/g, "\n"), "base64");

        return new NextResponse(signature, {
            headers: {
                "content-type": "text/plain",
                "cache-control": "no-store",
            },
        });
    } catch (error) {
        console.error("QZ signing failed", error);
        return NextResponse.json({ error: "Signing failed" }, { status: 500 });
    }
}
