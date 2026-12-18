import KeyCode from '../src/KeyCode';
import { createEvent } from '@testing-library/react';

describe('KeyCode.isEditableTarget', () => {
  it('recognizes editable targets created in or moved between documents', () => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    try {
      const doc = frame.contentDocument!;
      const editable = document.createElement('div');
      // jsdom does not implement isContentEditable.
      Object.defineProperty(editable, 'isContentEditable', { value: true });

      const cases = [
        [doc.createElement('input'), true],
        [doc.createElement('div'), false],
        [doc.adoptNode(document.createElement('input')), true],
        [document.adoptNode(doc.createElement('textarea')), true],
        [doc.adoptNode(document.createElement('select')), true],
        [doc.adoptNode(editable), true],
        [doc.createElementNS('http://www.w3.org/2000/svg', 'INPUT'), false],
      ] as const;

      for (const [target, expected] of cases) {
        const event = createEvent.keyDown(target) as KeyboardEvent;
        target.dispatchEvent(event);
        expect(KeyCode.isEditableTarget(event)).toBe(expected);
      }
    } finally {
      frame.remove();
    }
  });

  it('check editable target', () => {
    const eleList = [
      {
        element: 'window',
        expected: false,
      },
      {
        element: 'div',
        expected: false,
      },
      {
        element: 'input',
        expected: true,
      },
      {
        element: 'textarea',
        expected: true,
      },
      {
        element: 'select',
        expected: true,
      },
      {
        element: 'div',
        isContentEditable: true,
        expected: true,
      },
    ];

    eleList.forEach(({ element, isContentEditable, expected }) => {
      const target =
        element === 'window' ? window : document.createElement(element);
      if (isContentEditable) {
        // mock isContentEditable cause JSDOM don't support it
        Object.defineProperty(target, 'isContentEditable', { value: true });
      }
      const event = createEvent.keyDown(target) as KeyboardEvent;
      target.dispatchEvent(event);
      const result = KeyCode.isEditableTarget(event);

      expect(result).toBe(expected);
    });
  });
});
