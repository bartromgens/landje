import { expect, test } from '@playwright/test';

test('scripts and lists are sent compressed', { tag: '@smoke' }, async ({ request }) => {
  const index = await (await request.get('/')).text();
  const script = /<script src="(main[^"]*\.js)"/.exec(index)?.[1];
  expect(script, 'the main script in index.html').toBeTruthy();

  for (const path of [`/${script}`, '/content/photos.json']) {
    const response = await request.get(path, { headers: { 'Accept-Encoding': 'gzip, br' } });
    expect(response.ok(), path).toBe(true);
    expect(response.headers()['content-encoding'], path).toMatch(/^(br|gzip)$/);
  }
});
