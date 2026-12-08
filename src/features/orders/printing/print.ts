import qz from "qz-tray";
import type { Order } from "@/drizzle/schema";
import { formatReceiptPlain } from "@/features/orders/printing/receipt";

interface PrintArgs {
    order: Order;
    printerName: string;
    appName: string;
}

export async function printWithQz({ order, printerName, appName }: PrintArgs) {
    const receipt = formatReceiptPlain(order, appName);
    const payload = [
        {
            type: "html",
            format: "plain",
            data: `<pre style="font-family: monospace; white-space: pre; margin: 0;">${receipt}</pre>`,
        },
    ];

    try {
        const printer = await qz.printers.find(printerName);
        const config = qz.configs.create(printer);
        await qz.print(config, payload);
    } catch (error) {
        console.log(error);
    }
}

export async function ensureQzSecurity() {
    // The certificate is public; the private key stays on the server and
    // /api/qz/sign returns the signature (QZ's preferred method).
    const cert = process.env.NEXT_PUBLIC_QZ_CERT;

    if (
        cert &&
        qz.security &&
        typeof qz.security.setCertificatePromise === "function"
    ) {
        qz.security.setCertificatePromise(() => Promise.resolve(cert.trim()));
    }

    if (
        qz.security &&
        typeof qz.security.setSignatureAlgorithm === "function" &&
        typeof qz.security.setSignaturePromise === "function"
    ) {
        // Must match the hash used by /api/qz/sign (QZ Tray 2.1+).
        qz.security.setSignatureAlgorithm("SHA512");
        qz.security.setSignaturePromise(
            (toSign: string) =>
                (resolve: (signature: string) => void, reject: (error: unknown) => void) => {
                    fetch("/api/qz/sign", {
                        method: "POST",
                        headers: { "content-type": "text/plain" },
                        body: toSign,
                        cache: "no-store",
                    })
                        .then((response) =>
                            response.ok
                                ? response.text()
                                : Promise.reject(
                                      new Error(`QZ signing failed (${response.status})`),
                                  ),
                        )
                        .then(resolve, reject);
                },
        );
    }
}
