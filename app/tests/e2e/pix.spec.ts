import {test,expect} from "@playwright/test";
import {pixKey,pixPayload} from "../../lib/pix";
import {QRCodeSVG} from "qrcode.react";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";

test("PIX valida chave, valor e referência e gera QR local",()=>{
  expect(pixKey("123.456.789-09")).toBe("12345678909");
  expect(pixKey("12345678900")).toBe("");
  expect(pixKey("+55 (11) 99999-9999")).toBe("+5511999999999");
  expect(pixKey("Teste@Example.COM")).toBe("teste@example.com");
  expect(pixKey("")).toBe("");
  const id="01234567-89ab-4cde-8012-345678901234";
  const code=pixPayload("teste@example.com",1600,"Estúdio Serra",id);
  expect(code).toContain("0014br.gov.bcb.pix0117teste@example.com");
  expect(code).toContain("5303986540516.005802BR5913ESTUDIO SERRA");
  expect(code).toContain("05250123456789ab4cde8012345676304");
  expect(code.slice(-4)).toBe("5710");
  expect(renderToStaticMarkup(React.createElement(QRCodeSVG,{value:code}))).toContain("<svg");
  expect(()=>pixPayload("teste@example.com",99,"Estúdio",id)).toThrow();
});
