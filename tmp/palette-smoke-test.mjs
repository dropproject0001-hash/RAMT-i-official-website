import { chromium } from 'playwright';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });

  // 1. Check trigger exists
  const trigger = await page.$('[data-testid="theme-palette-trigger"]');
  console.log('Palette trigger exists:', !!trigger);
  if (!trigger) throw new Error('Trigger not found');

  // 2. Click trigger
  await trigger.click();
  await page.waitForTimeout(250);

  // 3. Check dialog opened
  const dialog = await page.$('[role="dialog"][aria-label="Color Palette & Mode Selector"]');
  console.log('Palette dialog opened:', !!dialog);
  if (!dialog) throw new Error('Dialog did not open');

  // 4. Check all 4 palettes listed
  const options = await page.$$('[role="option"]');
  console.log('Palette options count:', options.length);
  if (options.length !== 4) throw new Error(`Expected 4 options, found ${options.length}`);

  for (const opt of options) {
    const text = await opt.innerText();
    console.log('  Palette Option:', text.split('\n')[0]);
  }

  // 5. Click Monza Red
  await options[1].click();
  await page.waitForTimeout(250);

  // 6. Check active palette on html root
  const activePalette = await page.evaluate(() => document.documentElement.dataset.palette);
  const primaryColor = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ramti-primary').trim(),
  );
  console.log('Active root palette after Monza click:', activePalette);
  console.log('Computed --ramti-primary:', primaryColor);
  if (activePalette !== 'monza-red' || primaryColor !== '#EF4444') {
    throw new Error('Failed to set Monza Red palette in Dark mode');
  }

  // 7. Re-open and toggle to Light Mode
  const trigger2 = await page.$('[data-testid="theme-palette-trigger"]');
  await trigger2.click();
  await page.waitForTimeout(250);

  const lightModeBtn = await page.$('button[role="radio"]:has-text("Light Mode")');
  if (!lightModeBtn) throw new Error('Light mode toggle button not found');
  await lightModeBtn.click();
  await page.waitForTimeout(250);

  const activeTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  const lightPrimary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ramti-primary').trim(),
  );
  const lightBg = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ramti-bg').trim(),
  );
  console.log('Active root theme after Light Mode click:', activeTheme);
  console.log('Computed light --ramti-primary for Monza Red:', lightPrimary);
  console.log('Computed light --ramti-bg for Monza Red:', lightBg);

  if (activeTheme !== 'light' || lightPrimary !== '#DC2626') {
    throw new Error('Failed to set light mode tokens for Monza Red');
  }

  // 8. Re-open and select High-Voltage Amber
  const trigger3 = await page.$('[data-testid="theme-palette-trigger"]');
  await trigger3.click();
  await page.waitForTimeout(250);

  const amberOpt = await page.$$('[role="option"]');
  await amberOpt[2].click(); // High-Voltage Amber
  await page.waitForTimeout(250);

  const amberPrimary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ramti-primary').trim(),
  );
  console.log('Computed light --ramti-primary for High-Voltage Amber:', amberPrimary);
  if (amberPrimary !== '#D97706') {
    throw new Error('Failed to set High-Voltage Amber in Light mode');
  }

  // 9. Re-open and select Bavarian Ice Blue
  const trigger4 = await page.$('[data-testid="theme-palette-trigger"]');
  await trigger4.click();
  await page.waitForTimeout(250);

  const bmwOpt = await page.$$('[role="option"]');
  await bmwOpt[3].click(); // Bavarian Ice Blue
  await page.waitForTimeout(250);

  const bmwPrimary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ramti-primary').trim(),
  );
  console.log('Computed light --ramti-primary for Bavarian Ice Blue:', bmwPrimary);
  if (bmwPrimary !== '#2563EB') {
    throw new Error('Failed to set Bavarian Ice Blue in Light mode');
  }

  // 10. Mobile viewport check
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log('Mobile horizontal overflow:', mobileOverflow);
  if (mobileOverflow) throw new Error('Mobile horizontal overflow detected');

  await browser.close();
  console.log('ALL SMOKE TESTS PASSED PERFECTLY!');
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
