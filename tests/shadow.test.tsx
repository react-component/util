import { getShadowRoot, inShadow } from '../src/Dom/shadow';

describe('shadow', () => {
  describe('getShadowRoot', () => {
    it('recognizes a shadow root created inside an iframe', () => {
      const frame = document.createElement('iframe');
      document.body.appendChild(frame);
      try {
        const doc = frame.contentDocument!;
        const host = doc.createElement('div');
        doc.body.appendChild(host);
        const shadow = host.attachShadow({ mode: 'open' });
        const button = doc.createElement('button');
        shadow.appendChild(button);

        expect(getShadowRoot(button)).toBe(shadow);
        expect(inShadow(button)).toBe(true);
        expect(inShadow(host)).toBe(false);
      } finally {
        frame.remove();
      }
    });

    it('ignores ordinary document fragments', () => {
      const fragment = document.createDocumentFragment();
      const button = document.createElement('button');
      fragment.appendChild(button);

      expect(getShadowRoot(button)).toBeNull();
    });

    it('works when the global ShadowRoot constructor is unavailable', () => {
      const descriptor = Object.getOwnPropertyDescriptor(window, 'ShadowRoot')!;
      const button = document.createElement('button');
      Object.defineProperty(window, 'ShadowRoot', { value: undefined });
      try {
        expect(inShadow(button)).toBe(false);
      } finally {
        Object.defineProperty(window, 'ShadowRoot', descriptor);
      }
    });

    it('show work', () => {
      const shadowRoot = document.createElement('div');
      document.body.appendChild(shadowRoot);

      const shadow = shadowRoot.attachShadow({ mode: 'open' });
      const inShadowButton = document.createElement('button');
      shadow.appendChild(inShadowButton);

      expect(getShadowRoot(inShadowButton)).toBe(shadow);
    });

    it('show return null', () => {
      const button = document.createElement('button');
      document.body.appendChild(button);

      expect(getShadowRoot(button)).toBeNull();
    });

    it('should return null if dom is not appended', () => {
      const button = document.createElement('button');
      expect(getShadowRoot(button)).toBeNull();
    });
  });
});
