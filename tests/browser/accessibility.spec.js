const {test, expect} = require('@playwright/test');

for (const [path, ready] of [
  ['/', '.topic-card'], ['/bar-menu/', '#bar-group'], ['/bar-menu/#martini-asti','#bar-lesson img'],
  ['/signature-cocktails/', '.cocktails__link'], ['/cocktails/#negroni', '.recipe__photo'],
  ['/signature-cocktails/#tea-mandarin-spices','.recipe__photo'],
  ['/tools/preparations/', '.preparations__entry'], ['/tools/premixes/', '#premix-ingredients dd'],
  ['/tools/favorites/', '.favorites'], ['/topics/gin/', 'article']
]) {
  test('accessibility ' + path, async ({page}) => {
    await page.addInitScript({path: require.resolve('axe-core/axe.min.js')});
    await page.goto(path);
    await page.locator(ready).first().waitFor({timeout:5000});
    const issues = await page.evaluate(async () => {
      await document.fonts.ready;
      const result = await axe.run(document, {runOnly: {type:'tag', values:[
        'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'
      ]}});
      return result.violations.map(v => [v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    });
    expect(issues).toEqual([]);
  });
}
