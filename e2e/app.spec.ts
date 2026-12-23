import { expect, test } from '@playwright/test';

test('anota un pedido con abono y lo encuentra después de recargar', async ({ page }) => {
  await page.goto('/pedido/nuevo');
  await page.getByRole('button', { name: 'Cliente nuevo' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Ana');
  await page.getByLabel('Nombre (ej. Lasaña boloñesa)').fill('Boloñesa');
  await page.getByLabel('Precio').fill('45000');
  await page.getByRole('button', { name: 'Crear producto' }).click();

  await page.getByRole('button', { name: 'Dio un abono' }).click();
  await page.getByLabel('¿Cuánto abonó?').first().fill('450000');
  await expect(page.getByText('El abono es más que el total')).toBeVisible();
  await page.getByLabel('¿Cuánto abonó?').first().fill('20000');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Pedido de Ana guardado')).toBeVisible();

  await page.goto('/tabs/inicio');
  await expect(page.locator('app-inicio')).toContainText('1Faltan');
  await expect(page.locator('app-inicio app-tarjeta-pedido')).toContainText(/Debe \$\s25\.000/);
});
