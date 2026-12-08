import { parse, TextNode } from '../src'

// Raw-text and RCDATA elements (textarea, title, iframe, xmp, noembed,
// noframes, plaintext) parse their content as inert text in the browser.
// Treating that content as markup here and serializing it back out produced
// live elements on re-parse — a mutation XSS primitive.
describe('raw-text element content', () => {
	const cases = [
		['textarea', '<div><textarea><img src=x onerror=1>'],
		['title', '<div><title><img src=x onerror=1>'],
		['iframe', '<div><iframe><img src=x onerror=1>'],
		['xmp', '<div><xmp><img src=x onerror=1>'],
		['noembed', '<div><noembed><img src=x onerror=1>'],
		['noframes', '<div><noframes><img src=x onerror=1>'],
		['plaintext', '<div><plaintext><img src=x onerror=1>'],
	] as const;

	it.each(cases)('%s content is not re-parented as markup at EOF', (_tag, html) => {
		const serialized = parse(html).toString();
		// the markup-looking text must be entity-encoded so it cannot re-form
		expect(serialized).not.toMatch(/<img/);
		expect(serialized).toContain('&lt;img');
	});

	it.each(cases)('%s content is kept as text', (_tag, html) => {
		const root = parse(html);
		expect(root.text).toContain('<img src=x onerror=1>');
	});

	it('keeps closed raw-text content inert', () => {
		const serialized = parse('<div><textarea><img src=x onerror=1></textarea></div>').toString();
		expect(serialized).toBe('<div><textarea>&lt;img src=x onerror=1></textarea></div>');
	});

	it('keeps template children inside the template at EOF', () => {
		const serialized = parse('<div><template><img src=x onerror=1>').toString();
		// browsers auto-close the template and keep its content in the inert fragment
		expect(serialized).toBe('<div><template><img src=x onerror=1 /></template></div>');
	});

	it('serializes script content verbatim', () => {
		const serialized = parse('<div><script>if(1<2)run()</script></div>', { script: true }).toString();
		expect(serialized).toBe('<div><script>if(1<2)run()</script></div>');
	});

	it('escapes literal < in programmatically added text', () => {
		const root = parse('<div>a</div>');
		const div = root.querySelector('div')!;
		div.childNodes.push(new TextNode('1 < 2'));
		expect(div.toString()).toBe('<div>a1 &lt; 2</div>');
	});

	it('does not let plaintext content form elements', () => {
		const root = parse('<div><plaintext><b>bold</b>');
		expect(root.querySelectorAll('b').length).toEqual(0);
	});

	it('stray closing tags cannot escape a template', () => {
		const serialized = parse('<template><img src=x onerror=1></bogus><svg onload=1>').toString();
		// browsers ignore the unmatched closing tag: the svg stays inside the inert fragment
		expect(serialized).toBe('<template><img src=x onerror=1 /><svg onload=1></svg></template>');
	});

	it('closing tags cannot cross a nested template boundary', () => {
		const serialized = parse('<div><template><span><img src=x onerror=1></div><svg onload=1>').toString();
		expect(serialized.indexOf('</template><svg')).toBe(-1);
	});

	it('legitimate </template> still closes the template', () => {
		const serialized = parse('<template><img src=x></template><svg onload=1>').toString();
		expect(serialized).toBe('<template><img src=x /></template><svg onload=1></svg>');
	});

	it('keeps unclosed elements inside template at EOF', () => {
		const serialized = parse('<div><template><span><img src=x onerror=1>').toString();
		expect(serialized).toBe('<div><template><span><img src=x onerror=1 /></span></template></div>');
	});
});
