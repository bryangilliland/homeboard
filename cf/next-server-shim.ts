// Minimal stand-in for next/server's NextRequest when bundling API routes into a Cloudflare Worker.
export class NextRequest extends Request {
  get nextUrl(): URL & { clone(): URL } {
    const u = new URL(this.url) as URL & { clone(): URL };
    u.clone = () => new URL(this.url);
    return u;
  }
}
