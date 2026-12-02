import { Html, Head, Main, NextScript } from "next/document";
import Script from "next/script";
import { SYSTEM_BRANDING } from "../lib/branding";

export default function Document() {
  return (
    <Html lang="en" data-scroll-behavior="smooth">
      <Head>
        <link
          rel="icon"
          type="image/png"
          sizes="64x64"
          href={SYSTEM_BRANDING.faviconSrc}
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css"
        />
      </Head>
      <body>
        <Script src="https://cdn.tailwindcss.com" strategy="beforeInteractive" />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}

