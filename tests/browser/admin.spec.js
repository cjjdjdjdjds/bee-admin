import { test, expect } from "@playwright/test";

async function login(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Открыть демоверсию" }).click();
  await expect(
    page.getByRole("heading", { name: "Форум команды" }),
  ).toBeVisible();
}

test("login screen, explicit demo login, forum navigation and logout", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Вход в пространство" }),
  ).toBeVisible();
  await login(page);
  await expect(
    page.getByText("Изолированная тестовая база. ВК не подключён."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Новости и объявления Обновления/ })
    .click();
  await expect(page.locator("h1")).toHaveText("Новости и объявления");
  await page
    .getByRole("button", { name: /Добро пожаловать в пространство команды/ })
    .first()
    .click();
  await expect(page.locator("h1")).toHaveText(
    "Добро пожаловать в пространство команды",
  );
  await expect(
    page.getByText("Теперь все рабочие обсуждения", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Вход в пространство" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("create topic, reply, pin, close, reopen and delete through UI", async ({
  page,
}) => {
  await login(page);
  const title = `Тест обсуждения ${Date.now()}`;
  await page.getByRole("button", { name: "Создать тему", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Название темы").fill(title);
  await dialog
    .getByLabel("Текст обсуждения")
    .fill("Тестовая тема для проверки всех действий.");
  await dialog.getByRole("button", { name: "Важное", exact: true }).click();
  await dialog.getByRole("button", { name: "Опубликовать тему" }).click();
  await expect(page.locator("h1")).toHaveText(title);
  await page
    .getByPlaceholder("Напишите ваш ответ...")
    .fill("Спасибо за обсуждение!");
  await page.getByRole("button", { name: "Отправить ответ" }).click();
  await expect(
    page.getByText("Спасибо за обсуждение!", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Закрепить тему", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Открепить тему" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Закрыть тему", exact: true }).click();
  await expect(
    page.getByText("Обсуждение завершено", { exact: true }),
  ).toBeVisible();
  await expect(page.getByPlaceholder("Напишите ваш ответ...")).toHaveCount(0);
  await page.getByRole("button", { name: "Открыть тему", exact: true }).click();
  await expect(page.getByPlaceholder("Напишите ваш ответ...")).toBeVisible();
  await page.getByRole("button", { name: "Удалить тему", exact: true }).click();
  await page.getByRole("button", { name: "Да, удалить" }).click();
  await expect(
    page.getByRole("heading", { name: "Форум команды" }),
  ).toBeVisible();
});

test("role colors, prefixes, permissions and administrator assignment", async ({
  page,
}) => {
  await login(page);
  const suffix = String(Date.now()).slice(-8);
  const name = `Тест роль ${suffix}`;
  await page.getByRole("button", { name: "Роли и права", exact: true }).click();
  await page.getByRole("button", { name: "Создать роль", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Название роли").fill(name);
  await dialog
    .getByLabel("Префикс в обсуждениях", { exact: false })
    .fill("TEST");
  await dialog.getByRole("button", { name: "Цвет #cb8de1" }).click();
  await dialog.getByLabel("Просмотр форума", { exact: false }).uncheck();
  await dialog.getByLabel("Просмотр форума", { exact: false }).check();
  await dialog.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: /Администраторы/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Добавить администратора" }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Username ВКонтакте", { exact: false })
    .fill(`test_${suffix}`);
  await dialog
    .getByLabel("Имя участника", { exact: false })
    .fill(`Тест участник ${suffix}`);
  await dialog.getByLabel("Роль участника").selectOption({ label: name });
  await dialog.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(
    page.getByText(`@test_${suffix}`, { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Удалить test_${suffix}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Да, удалить" }).click();
  await expect(page.getByText(`@test_${suffix}`, { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Роли и права", exact: true }).click();
  await page.getByRole("button", { name: `Удалить роль ${name}` }).click();
  await page.getByRole("button", { name: "Да, удалить" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
});

test("mobile layout: no horizontal overflow, drawer navigation, tags and settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("button", { name: "Теги", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Теги", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Создать тег", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const name = `Тег ${Date.now()}`;
  await dialog.getByLabel("Название тега").fill(name);
  await dialog.getByRole("button", { name: "Цвет #63baa6" }).click();
  await dialog.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: `Удалить тег ${name}` }).click();
  await page.getByRole("button", { name: "Да, удалить" }).click();
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("button", { name: "Настройки и помощь" }).click();
  await expect(
    page.getByRole("heading", { name: "Настройки пространства" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
