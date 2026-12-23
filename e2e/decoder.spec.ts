import { expect, test } from "@playwright/test";
import { getButtonsUiDictionary } from "@/features/localization/services/ui-language-dictionary.service";
import {
  DefaultTokensValues,
  DefaultTokenWithKeysModel,
  DefaultTokenWithSecretModel,
} from "@/features/common/values/default-tokens.values";
import { dataTestidDictionary } from "@/libs/testing/data-testid.dictionary";
import {
  isDigitalSignatureAlg,
  isHmacAlg,
  isNoneAlg,
} from "@/features/common/services/jwt.service";
import {
  checkJwtEditorStatusBarMessage,
  checkJwtEditorNotificationBarMessage,
  checkSecretKeyDecoderEditorStatusBarMessage,
  E2E_BASE_URL,
  expectToBeNonNull,
  getDecoderJwtEditor,
  getDecoderJwtEditorInput,
  getLang,
  hasMlDsaSupport,
} from "./e2e.utils";
import { MessageStatusValue, MessageTypeValue } from "./e2e.values";
import { JwtDictionaryModel, JwtSignedWithDigitalModel } from "./e2e.models";
import jwts from "./jwt.json" with { type: "json" };
import { EncodingValues } from "@/features/common/values/encoding.values";
import { isMlDsaAlgorithm } from "@/features/common/values/jws-alg-header-parameter-values.dictionary";
import { AsymmetricKeyFormatValues } from "@/features/common/values/asymmetric-key-format.values";

const TestJwts = (jwts as JwtDictionaryModel).byAlgorithm;

test.describe("Can interact with JWT Decoder JWT editor", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(E2E_BASE_URL);
  });

  test("Can read default value in JWT editor", async ({ page }) => {
    const jwtEditorInput = getDecoderJwtEditorInput(page);

    await expect(jwtEditorInput).toHaveValue(
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.KMUFsIDTnFmyG3nMiGM6H9FNFUROf3wh7SmqJp-QV30"
    );
  });

  test("can edit value in JWT editor", async ({ page }) => {
    const inputValue = (TestJwts.RS512 as JwtSignedWithDigitalModel).withPemKey
      .jwt;

    const jwtEditorInput = getDecoderJwtEditorInput(page);
    await jwtEditorInput.fill(inputValue);

    await expect(jwtEditorInput).toHaveValue(inputValue);
  });

  test("can copy value in JWT editor", async ({
    page,
    context,
    browserName,
  }) => {
    const permissions =
      browserName === "firefox" ? [] : ["clipboard-read", "clipboard-write"];
    const inputValue = (TestJwts.RS512 as JwtSignedWithDigitalModel).withPemKey
      .jwt;
    await context.grantPermissions(permissions);

    const lang = await getLang(page);
    expectToBeNonNull(lang);

    const buttonsUiDictionary = getButtonsUiDictionary(lang);

    const jwtEditor = getDecoderJwtEditor(page);
    const jwtEditorInput = getDecoderJwtEditorInput(page);

    await jwtEditorInput.fill(inputValue);

    const copyButton = jwtEditor.getByRole("button", {
      name: buttonsUiDictionary.copyButton.idle.label,
    });

    await copyButton.click();

    const clipboardContent = await page.evaluate(() =>
      navigator.clipboard.readText()
    );

    expect(clipboardContent).toBe(inputValue);
  });

  test("can clear value in JWT editor", async ({ page }) => {
    const lang = await getLang(page);
    expectToBeNonNull(lang);

    const buttonsUiDictionary = getButtonsUiDictionary(lang);

    const jwtEditor = getDecoderJwtEditor(page);
    const jwtEditorInput = getDecoderJwtEditorInput(page);

    const clearButton = jwtEditor.getByRole("button", {
      name: buttonsUiDictionary.clearButton.label,
    });
    await clearButton.click();

    await expect(jwtEditorInput).toHaveValue("");
  });
});

test.describe("Persisted payload Claims Breakdown", () => {
  test.use({ timezoneId: "Pacific/Kiritimati" });

  test("reloads without a hydration error and shows the browser's local time", async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];
    page.on("pageerror", (error) => {
      if (/hydrat|Minified React error #418/i.test(error.message)) {
        hydrationErrors.push(error.message);
      }
    });

    await page.goto(E2E_BASE_URL);
    const payload = page.getByRole("region", { name: "Decoded Payload" });
    const claimsTab = payload.getByRole("tab", { name: /Claims Breakdown/ });
    await claimsTab.click();
    await expect(claimsTab).toHaveAttribute("aria-selected", "true");

    await page.reload();

    await expect(claimsTab).toHaveAttribute("aria-selected", "true");
    const issuedAt = 1516239022;
    const localDate = await page.evaluate(
      (timestamp) => new Date(timestamp * 1000).toString(),
      issuedAt,
    );
    await expect(payload).toContainText(`${issuedAt} (${localDate})`);
    await expect(
      page.getByText("Signature Verified", { exact: true }),
    ).toBeVisible();
    expect(hydrationErrors).toEqual([]);
  });
});

test.describe("Can generate JWT examples", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(E2E_BASE_URL);
  });

  test.describe("Can generate a JWT decoder example", () => {
    test.beforeEach(async ({ page }) => {
      const algorithmPicker = page.getByRole("combobox", {
        name: "Debugger picker",
      });
      const algorithmPickerRegion = page
        .getByRole("region")
        .filter({ has: algorithmPicker });
      const pickerControl = algorithmPicker.locator(
        'xpath=ancestor::div[contains(@class, "react-select__control")]',
      );

      await expect(algorithmPickerRegion).toHaveAttribute("aria-busy", "false");
      await pickerControl.dispatchEvent("mousedown", { button: 0 });
      await expect(page.getByRole("listbox")).toBeVisible();
    });

    const options = Object.keys(DefaultTokensValues);

    options.forEach((option) => {
      test(`can generate a JWT decoder example for ${option}`, async ({
        page,
      }) => {
        if (isMlDsaAlgorithm(option)) {
          test.skip(
            !(await hasMlDsaSupport(page, option)),
            "ML-DSA is not supported by this browser",
          );
        }

        const lang = await getLang(page);
        expectToBeNonNull(lang);

        const decoderWidget = page.getByTestId(dataTestidDictionary.decoder.id);
        await page
          .getByRole("listbox")
          .getByRole("option", { name: option })
          .dispatchEvent("click");

        const targetToken = DefaultTokensValues[option];

        const jwtEditor = decoderWidget.getByTestId(
          dataTestidDictionary.decoder.jwtEditor.id
        );
        const jwtEditorInput = jwtEditor.getByRole("textbox");

        await expect(jwtEditorInput).toHaveValue(targetToken.token);

        await checkJwtEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        if (isNoneAlg(option)) {
          await checkJwtEditorNotificationBarMessage({
            page,
            type: MessageTypeValue.WARNING,
            status: MessageStatusValue.VISIBLE,
          });

          return;
        }

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        const secretKeyEditor = decoderWidget.getByTestId(
          dataTestidDictionary.decoder.secretKeyEditor.id
        );
        const secretKeyInput = secretKeyEditor.getByRole("textbox");

        if (isHmacAlg(option)) {
          const symmetricToken = targetToken as DefaultTokenWithSecretModel;
          await expect(secretKeyInput).toHaveValue(symmetricToken.secret);

          await checkSecretKeyDecoderEditorStatusBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          const isEncodingSwitchChecked = await page
            .getByRole("switch")
            .isChecked();

          const encodingValue = isEncodingSwitchChecked
            ? EncodingValues.BASE64URL
            : EncodingValues.UTF8;

          expect(encodingValue).toBe(symmetricToken.secretEncoding);

          return;
        }

        if (isDigitalSignatureAlg(option)) {
          const asymmetricToken = targetToken as DefaultTokenWithKeysModel;
          await expect(secretKeyInput).toHaveValue(asymmetricToken.publicKey);

          await checkSecretKeyDecoderEditorStatusBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          const formatValue = await page
            .locator(".react-select__single-value")
            .nth(1)
            .innerText();

          expect(formatValue).toBe(asymmetricToken.publicKeyFormat);

          return;
        }

        throw new Error(`Unsupported alg: ${option}`);
      });
    });
  });
});

test.describe("decode JWTs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(E2E_BASE_URL);
  });

  test("detects pasted public key formats", async ({ page }) => {
    const token = DefaultTokensValues.ES256 as DefaultTokenWithKeysModel;
    const { kty, crv, x, y } = token.jwk as JsonWebKey;
    const publicKey = { kty, crv, x, y };
    const decoderWidget = page.getByTestId(dataTestidDictionary.decoder.id);
    const secretKeyEditor = decoderWidget.getByTestId(
      dataTestidDictionary.decoder.secretKeyEditor.id,
    );
    const secretKeyEditorInput = secretKeyEditor.getByRole("textbox");

    await getDecoderJwtEditorInput(page).fill(token.token);
    await expect(
      page
        .locator(".react-select__single-value")
        .filter({ hasText: AsymmetricKeyFormatValues.PEM }),
    ).toBeVisible();

    await secretKeyEditorInput.fill(JSON.stringify(publicKey));
    await expect(secretKeyEditorInput).toHaveValue(
      JSON.stringify(publicKey, null, 2),
    );
    await expect(
      page
        .locator(".react-select__single-value")
        .filter({ hasText: AsymmetricKeyFormatValues.JWK }),
    ).toBeVisible();
    await checkSecretKeyDecoderEditorStatusBarMessage({
      page,
      type: MessageTypeValue.SUCCESS,
      status: MessageStatusValue.VISIBLE,
    });

    await secretKeyEditorInput.fill(token.publicKey);
    await expect(secretKeyEditorInput).toHaveValue(token.publicKey);
    await expect(
      page
        .locator(".react-select__single-value")
        .filter({ hasText: AsymmetricKeyFormatValues.PEM }),
    ).toBeVisible();
    await checkSecretKeyDecoderEditorStatusBarMessage({
      page,
      type: MessageTypeValue.SUCCESS,
      status: MessageStatusValue.VISIBLE,
    });
  });

  const options = Object.keys(DefaultTokensValues);

  options.forEach((option) => {
    test(`Can input a JWT signed with ${option}`, async ({ page }) => {
      if (isMlDsaAlgorithm(option)) {
        test.skip(
          !(await hasMlDsaSupport(page, option)),
          "ML-DSA is not supported by this browser",
        );
      }

      const lang = await getLang(page);
      expectToBeNonNull(lang);

      const decoderWidget = page.getByTestId(dataTestidDictionary.decoder.id);

      const jwtEditor = decoderWidget.getByTestId(
        dataTestidDictionary.decoder.jwtEditor.id
      );
      const jwtEditorInput = jwtEditor.getByRole("textbox");

      const testJwt = TestJwts[option];

      if (isNoneAlg(option) && testJwt.type === "unsecured") {
        const jwt = testJwt.jwt;
        await jwtEditorInput.fill(jwt);

        await expect(jwtEditorInput).toHaveValue(jwt);

        await checkJwtEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.WARNING,
          status: MessageStatusValue.VISIBLE,
        });

        const decodedHeader = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
          .innerText();
        const decodedPayload = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
          .innerText();

        expect(decodedHeader).toBe(testJwt.header);
        expect(decodedPayload).toBe(testJwt.payload);

        return;
      }

      if (isHmacAlg(option) && testJwt.type === "hmac") {
        const entryWithUtf8Secret = testJwt.withUtf8Secret;
        const jwt = entryWithUtf8Secret.jwt;
        await jwtEditorInput.fill(jwt);

        await expect(jwtEditorInput).toHaveValue(jwt);

        await checkJwtEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.ERROR,
          status: MessageStatusValue.VISIBLE,
        });

        const secretKeyEditor = decoderWidget.getByTestId(
          dataTestidDictionary.decoder.secretKeyEditor.id
        );
        const secretKeyEditorInput = secretKeyEditor.getByRole("textbox");

        await secretKeyEditorInput.fill(entryWithUtf8Secret.secret);

        await expect(secretKeyEditorInput).toHaveValue(
          entryWithUtf8Secret.secret
        );

        await checkSecretKeyDecoderEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        const isEncodingSwitchChecked = await page
          .getByRole("switch")
          .isChecked();

        const encodingValue = isEncodingSwitchChecked
          ? EncodingValues.BASE64URL
          : EncodingValues.UTF8;

        expect(encodingValue).toBe(entryWithUtf8Secret.secretEncoding);

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        const decodedHeader = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
          .innerText();
        const decodedPayload = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
          .innerText();

        expect(decodedHeader).toBe(entryWithUtf8Secret.header);
        expect(decodedPayload).toBe(entryWithUtf8Secret.payload);

        {
          const entryWithBase64urlSecret = testJwt.withBase64urlSecret;

          await jwtEditorInput.fill(entryWithBase64urlSecret.jwt);

          await checkJwtEditorStatusBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          await checkJwtEditorNotificationBarMessage({
            page,
            type: MessageTypeValue.ERROR,
            status: MessageStatusValue.VISIBLE,
          });

          await checkSecretKeyDecoderEditorStatusBarMessage({
            page,
            type: MessageTypeValue.ERROR,
            status: MessageStatusValue.VISIBLE,
          });

          const encodingSwitch = await page.getByTestId(dataTestidDictionary.encoder.switch)
          expect(encodingSwitch).toBeVisible()

          if (
            entryWithBase64urlSecret.secretEncoding === EncodingValues.BASE64URL
          )
            await encodingSwitch.click();

          await secretKeyEditorInput.fill(entryWithBase64urlSecret.secret);

          await checkJwtEditorStatusBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          await checkJwtEditorNotificationBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          await checkSecretKeyDecoderEditorStatusBarMessage({
            page,
            type: MessageTypeValue.SUCCESS,
            status: MessageStatusValue.VISIBLE,
          });

          const decodedHeader = await decoderWidget
            .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
            .innerText();
          const decodedPayload = await decoderWidget
            .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
            .innerText();

          expect(decodedHeader).toBe(entryWithBase64urlSecret.header);
          expect(decodedPayload).toBe(entryWithBase64urlSecret.payload);
        }
      }

      if (isDigitalSignatureAlg(option) && testJwt.type === "digital") {
        const entry = testJwt.withPemKey;
        await jwtEditorInput.fill(entry.jwt);

        await expect(jwtEditorInput).toHaveValue(entry.jwt);

        await checkJwtEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.WARNING,
          status: MessageStatusValue.VISIBLE,
        });

        const secretKeyEditor = decoderWidget.getByTestId(
          dataTestidDictionary.decoder.secretKeyEditor.id
        );
        const secretKeyEditorInput = secretKeyEditor.getByRole("textbox");

        await secretKeyEditorInput.fill(entry.publicKey);

        await expect(secretKeyEditorInput).toHaveValue(entry.publicKey);

        await checkSecretKeyDecoderEditorStatusBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        const formatValue = await page
          .locator(".react-select__single-value")
          .innerText();

        expect(formatValue).toBe(entry.publicKeyFormat);

        await checkJwtEditorNotificationBarMessage({
          page,
          type: MessageTypeValue.SUCCESS,
          status: MessageStatusValue.VISIBLE,
        });

        const decodedHeader = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
          .innerText();
        const decodedPayload = await decoderWidget
          .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
          .innerText();

        expect(decodedHeader).toBe(entry.header);
        expect(decodedPayload).toBe(entry.payload);

        {
          const entrywithJwkKey = testJwt.withJwkKey;

          await jwtEditorInput.fill(entrywithJwkKey.jwt);

          if (option.includes("RS")) {
            await checkJwtEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkJwtEditorNotificationBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkSecretKeyDecoderEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            const pemFormatPickerControl = page
              .locator(".react-select__single-value")
              .filter({ hasText: entry.publicKeyFormat })
              .locator(
                'xpath=ancestor::div[contains(@class, "react-select__control")]'
              );
            await pemFormatPickerControl.dispatchEvent("mousedown", {
              button: 0,
            });
            await page
              .getByRole("listbox")
              .getByRole("option", {
                name: entrywithJwkKey.publicKeyFormat,
                exact: true,
              })
              .dispatchEvent("click");

            await expect
              .poll(async () => {
                try {
                  return JSON.parse(await secretKeyEditorInput.inputValue());
                } catch {
                  return null;
                }
              })
              .toStrictEqual(entrywithJwkKey.publicKey);

            await expect
              .poll(async () => {
                const value = await secretKeyEditorInput.inputValue();

                try {
                  return value === JSON.stringify(JSON.parse(value), null, 2);
                } catch {
                  return false;
                }
              })
              .toBe(true);
            await expect(
              secretKeyEditor.locator("pre .token.property").first(),
            ).toBeVisible();

            await checkJwtEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkJwtEditorNotificationBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkSecretKeyDecoderEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            const decodedHeader = await decoderWidget
              .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
              .innerText();
            const decodedPayload = await decoderWidget
              .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
              .innerText();

            expect(decodedHeader).toBe(entrywithJwkKey.header);
            expect(decodedPayload).toBe(entrywithJwkKey.payload);

            const jwkFormatPickerControl = page
              .locator(".react-select__single-value")
              .filter({ hasText: entrywithJwkKey.publicKeyFormat })
              .locator(
                'xpath=ancestor::div[contains(@class, "react-select__control")]'
              );
            await jwkFormatPickerControl.dispatchEvent("mousedown", {
              button: 0,
            });
            await page
              .getByRole("listbox")
              .getByRole("option", {
                name: entry.publicKeyFormat,
                exact: true,
              })
              .dispatchEvent("click");

            await expect(secretKeyEditorInput).toHaveValue(entry.publicKey);

            await checkSecretKeyDecoderEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });
          }

          if (
            option.includes("ES") ||
            option.includes("PS") ||
            isMlDsaAlgorithm(option)
          ) {
            await checkJwtEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkJwtEditorNotificationBarMessage({
              page,
              type: MessageTypeValue.WARNING,
              status: MessageStatusValue.VISIBLE,
            });

            await checkSecretKeyDecoderEditorStatusBarMessage({
              page,
              type: MessageTypeValue.ERROR,
              status: MessageStatusValue.VISIBLE,
            });

            const pemFormatPickerControl = page
              .locator(".react-select__single-value")
              .filter({ hasText: entry.publicKeyFormat })
              .locator(
                'xpath=ancestor::div[contains(@class, "react-select__control")]'
              );
            await pemFormatPickerControl.dispatchEvent("mousedown", {
              button: 0,
            });
            await page
              .getByRole("listbox")
              .getByRole("option", {
                name: entrywithJwkKey.publicKeyFormat,
                exact: true,
              })
              .dispatchEvent("click");

            await secretKeyEditorInput.fill(
              JSON.stringify(entrywithJwkKey.publicKey),
            );
            await expect(secretKeyEditorInput).toHaveValue(
              JSON.stringify(entrywithJwkKey.publicKey, null, 2),
            );
            await expect(
              secretKeyEditor.locator("pre .token.property").first(),
            ).toBeVisible();

            await checkJwtEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkJwtEditorNotificationBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            await checkSecretKeyDecoderEditorStatusBarMessage({
              page,
              type: MessageTypeValue.SUCCESS,
              status: MessageStatusValue.VISIBLE,
            });

            const decodedHeader = await decoderWidget
              .getByTestId(dataTestidDictionary.decoder.decodedHeader.json.id)
              .innerText();
            const decodedPayload = await decoderWidget
              .getByTestId(dataTestidDictionary.decoder.decodedPayload.json.id)
              .innerText();

            expect(decodedHeader).toBe(entrywithJwkKey.header);
            expect(decodedPayload).toBe(entrywithJwkKey.payload);
          }
        }
      }
    });
  });
});

test("Can decode JWTs signed with a non-supported algorithm", async ({
  page,
}) => {
  const jwtSignedWithNotSupportedAlgorithm =
    "eyJhbGciOiJCUDI1NlIxIiwidHlwIjoiYXQrSldUIiwia2lkIjoic2lnIn0.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.kSA6uak_GNjbj_X7Va8OCSWe3h1lxU_xlonWFKkenAIYCG6ylCjGoRj9ZIQFAV-XAueyPvYkKU1EuDF5t9Y0Ag";
  const expectedDecodedHeader = {
    alg: "BP256R1",
    typ: "at+JWT",
    kid: "sig",
  };
  const expectedDecodedPayload = {
    sub: "1234567890",
    name: "John Doe",
    admin: true,
    iat: 1516239022,
  };

  await page.goto(E2E_BASE_URL);

  const lang = await getLang(page);
  expectToBeNonNull(lang);

  const decoderWidget = page.getByTestId(dataTestidDictionary.decoder.id);

  const jwtEditor = decoderWidget.getByTestId(
    dataTestidDictionary.decoder.jwtEditor.id
  );
  const jwtEditorInput = jwtEditor.getByRole("textbox");

  await jwtEditorInput.fill(jwtSignedWithNotSupportedAlgorithm);

  await expect(jwtEditorInput).toHaveValue(jwtSignedWithNotSupportedAlgorithm);

  await checkJwtEditorStatusBarMessage({
    page,
    type: MessageTypeValue.ERROR,
    status: MessageStatusValue.VISIBLE,
  });

  await checkJwtEditorNotificationBarMessage({
    page,
    type: MessageTypeValue.WARNING,
    status: MessageStatusValue.VISIBLE,
  });

  await expect(
    decoderWidget.getByTestId(
      dataTestidDictionary.decoder.decodedHeader.json.id
    )
  ).toHaveText(JSON.stringify(expectedDecodedHeader, null, 2), {
    useInnerText: true,
  });

  await expect(
    decoderWidget.getByTestId(
      dataTestidDictionary.decoder.decodedPayload.json.id
    )
  ).toHaveText(JSON.stringify(expectedDecodedPayload, null, 2), {
    useInnerText: true,
  });

  const secretKeyEditor = decoderWidget.getByTestId(
    dataTestidDictionary.decoder.secretKeyEditor.id
  );

  await expect(secretKeyEditor).not.toBeVisible();
});

test.describe("Decode pieces of JWTs in Base64Url", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(E2E_BASE_URL);
  });

  const testCases = [
    {
      description:
        "it should decode a single segment or JWT piece that doesn't include the alg property when decoded",
      jwtPiece:
        "eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0",
      expectedDecodedOutput: {
        sub: "1234567890",
        name: "John Doe",
        admin: true,
        iat: 1516239022,
      },
    },
    {
      description:
        "it should decode a single segment or JWT piece that includes the alg property when decoded",
      jwtPiece: "eyJhbGciOiJCUDI1NlIxIiwidHlwIjoiYXQrSldUIiwia2lkIjoic2lnIn0",
      expectedDecodedOutput: {
        alg: "BP256R1",
        typ: "at+JWT",
        kid: "sig",
      },
    },
  ];

  testCases.forEach(({ description, jwtPiece, expectedDecodedOutput }) => {
    test(description, async ({ page }) => {
      const lang = await getLang(page);
      expectToBeNonNull(lang);

      const decoderWidget = page.getByTestId(dataTestidDictionary.decoder.id);

      const jwtEditor = decoderWidget.getByTestId(
        dataTestidDictionary.decoder.jwtEditor.id
      );
      const jwtEditorInput = jwtEditor.getByRole("textbox");

      await jwtEditorInput.fill(jwtPiece);

      await expect(jwtEditorInput).toHaveValue(jwtPiece);

      await checkJwtEditorStatusBarMessage({
        page,
        type: MessageTypeValue.ERROR,
        status: MessageStatusValue.VISIBLE,
      });

      await checkJwtEditorNotificationBarMessage({
        page,
        type: MessageTypeValue.WARNING,
        status: MessageStatusValue.VISIBLE,
      });

      await expect(
        decoderWidget.getByTestId(
          dataTestidDictionary.decoder.decodedHeader.json.id
        )
      ).toHaveText(JSON.stringify(expectedDecodedOutput, null, 2), {
        useInnerText: true,
      });

      await expect(
        decoderWidget.getByTestId(
          dataTestidDictionary.decoder.decodedPayload.json.id
        )
      ).toBeEmpty();

      const secretKeyEditor = decoderWidget.getByTestId(
        dataTestidDictionary.decoder.secretKeyEditor.id
      );

      await expect(secretKeyEditor).not.toBeVisible();
    });
  });
});
