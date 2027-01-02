import {test,expect} from "@playwright/test";
import {catalog,planAccess,publicPlans} from "../../lib/plan-benefits";
test("permissões e comparação comercial seguem os mesmos patamares",()=>{
  for(const [i,code] of publicPlans.entries()){
    const expected={intro:i>=1,mark:true,logoMark:i>=1,design:i>=1,cover:i>=2,video:i===3,portfolio:i===3,pix:i>=1,email:i>=1};
    expect(planAccess(code)).toMatchObject(expected);
    for(const locale of ["pt","en","es"] as const)expect(catalog(locale).benefits(code)).toMatchObject(expected);
  }
  expect(planAccess("legacy")).toEqual(planAccess("studio"));
  expect(planAccess("sem_plano").portfolio).toBe(false);
});
