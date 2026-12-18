import { test as base, expect } from "@playwright/test";

// The disposable Next dev server only speaks HTTP. WebKit upgrades even
// localhost subresources to HTTPS and fails TLS before React can start.
// Scope this exception to test HTML on the loopback server only.
export const test=base.extend({
  page:async({page,browserName},use)=>{
    if(browserName==="webkit"){
      await page.route("http://localhost:3000/pt/g/**",async route=>{
        if(route.request().resourceType()!=="document")return route.fallback();
        const response=await route.fetch({maxRedirects:0});
        const headers=response.headers();
        const csp=headers["content-security-policy"];
        if(csp)headers["content-security-policy"]=csp.split(";")
          .filter(directive=>directive.trim()!=="upgrade-insecure-requests").join(";");
        await route.fulfill({response,headers});
      });
    }
    await use(page);
  }
});
export {expect};
