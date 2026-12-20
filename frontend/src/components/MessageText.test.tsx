import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageText } from "./MessageText";

describe("message links", () => {
  it("keeps query strings, fragments and balanced parentheses inside the link", () => {
    const href = "https://devpost.com/edit?campaign=cosmo-2026&draft=abc%2B123#form";
    const html = renderToStaticMarkup(<MessageText text={"Submit (\n" + href + "). See https://example.com/wiki/Map_(math)."} />);
    expect(html).toContain('href="' + href.replace("&", "&amp;") + '"');
    expect(html).toContain("</a>). See ");
    expect(html).toContain('href="https://example.com/wiki/Map_(math)"');
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
  });

  it("separates adjacent footer links and makes support addresses clickable", () => {
    const html = renderToStaticMarkup(<MessageText text={
      "Support+help@devpost.com | www.devpost.com\n(https://discord.com/invite/xyz)Devpost X (https://x.com/devpost)"
    } />);
    expect(html).toContain('href="mailto:Support+help@devpost.com"');
    expect(html).toContain('href="https://www.devpost.com"');
    expect(html).toContain('href="https://discord.com/invite/xyz"');
    expect(html).toContain("</a>)Devpost X (");
    expect(html).toContain('href="https://x.com/devpost"');
  });

  it("shows the destination of a named link without redirecting visible URLs", () => {
    const html = renderToStaticMarkup(<MessageText text="Register now or go to https://school.ca" anchors={[
      { label: "Register now", href: "https://forms.gle/abc" },
      { label: "https://school.ca", href: "https://different.example/path" },
    ]}/>);
    expect(html).toContain('href="https://forms.gle/abc"');
    expect(html).toContain("(forms.gle)");
    expect(html).toContain('href="https://school.ca"');
    expect(html).not.toContain("different.example");
  });

  it("keeps markup inert and skips unsafe, ambiguous or malformed links", () => {
    const html = renderToStaticMarkup(<MessageText text={'<script>alert(1)</script> Open Try Try More ftp://example.com'} anchors={[
      { label: "Open", href: "javascript:alert(1)" },
      { label: "More", href: "https://" },
      { label: "Try", href: "https://example.org" },
    ]}/>);
    expect(html).not.toContain("<a ");
    expect(html).toContain("&lt;script&gt;");
  });
});
