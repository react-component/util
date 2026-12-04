/* eslint-disable class-methods-use-this */
import React, { useEffect, useRef, useState } from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { spyElementPrototype } from '../src/test/domHook';
import {
  getFocusNodeList,
  lockFocus,
  triggerFocus,
  useLockFocus,
} from '../src/Dom/focus';

describe('focus', () => {
  beforeAll(() => {
    spyElementPrototype(HTMLElement, 'offsetParent', {
      get: () => document.body,
    });
  });

  it('getFocusNodeList', () => {
    const div = document.createElement('div');
    div.setAttribute('tabIndex', '0');
    document.body.appendChild(div);

    div.innerHTML = [
      '<input disabled />',
      '<button></button>',
      '<textarea tabindex="-1"></textarea>',
      '<a>noop</a>',
      '<a href="light">go</a>',
      '<div contenteditable="true"></div>',
    ].join('');

    (div.lastChild as any).isContentEditable = true;

    const focusList = getFocusNodeList(div);
    expect(focusList).toHaveLength(4);

    const tabFocusList = getFocusNodeList(div, true);
    expect(tabFocusList).toHaveLength(5);
  });

  it('triggerFocus should set cursor position for textarea', () => {
    const textarea = document.createElement('textarea');
    textarea.value = 'test content';

    const focusSpy = jest.spyOn(textarea, 'focus');
    const setSelectionRangeSpy = jest.spyOn(textarea, 'setSelectionRange');

    // Test cursor: 'start'
    triggerFocus(textarea, { cursor: 'start' });
    expect(setSelectionRangeSpy).toHaveBeenCalledWith(0, 0);

    // Test cursor: 'end'
    triggerFocus(textarea, { cursor: 'end' });
    expect(setSelectionRangeSpy).toHaveBeenCalledWith(12, 12); // 'test content'.length = 12

    // Test cursor: 'all'
    triggerFocus(textarea, { cursor: 'all' });
    expect(setSelectionRangeSpy).toHaveBeenCalledWith(0, 12); // select all text

    expect(focusSpy).toHaveBeenCalledTimes(3);

    focusSpy.mockRestore();
    setSelectionRangeSpy.mockRestore();
  });

  describe('lockFocus Tab boundaries', () => {
    const unlocks: VoidFunction[] = [];
    const lock = (container: HTMLElement) => {
      unlocks.push(lockFocus(container, String(unlocks.length)));
    };
    const tab = (shiftKey = false) =>
      fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey });

    // JSDOM has no layout or native keyboard navigation.
    const focusDocumentEdge = (backward = false) => {
      const guard = (
        backward
          ? document.body.firstElementChild
          : document.body.lastElementChild
      ) as HTMLElement;
      expect(guard.tabIndex).toBe(backward ? 1 : 0);
      guard.focus();
      expect(guard.isConnected).toBe(false);
    };

    beforeEach(() => {
      jest
        .spyOn(Element.prototype, 'getClientRects')
        .mockReturnValue({ length: 1 } as DOMRectList);
    });
    afterEach(() => {
      while (unlocks.length) unlocks.pop()();
      jest.restoreAllMocks();
    });

    it.each([
      ['buttons', '<button id="first">A</button><button id="last">B</button>'],
      [
        'mixed tab indexes',
        '<button id="last" tabindex="0">A</button><button tabindex="2">B</button><button id="first" tabindex="1">C</button>',
      ],
      [
        'equal tab indexes',
        '<button tabindex="2">A</button><button id="first" tabindex="1">B</button><button tabindex="1">C</button><button id="last" tabindex="2">D</button>',
      ],
      [
        'summary',
        '<button id="first">A</button><details><summary id="last">More</summary></details>',
      ],
      [
        'radio group at the end',
        '<button id="first">A</button><input type="radio" checked name="g" id="last"><input type="radio" name="g">',
      ],
      [
        'radio group at the start',
        '<input type="radio" name="g"><input type="radio" checked name="g" id="first"><button id="last">B</button>',
      ],
    ])('wraps to the sequential endpoints for %s', (_, markup) => {
      const { container } = render(<div />);
      container.firstElementChild.innerHTML = markup;
      lock(container);
      const first = container.querySelector<HTMLElement>('#first');
      const last = container.querySelector<HTMLElement>('#last');

      first.focus();
      expect(tab()).toBe(true);
      last.focus(); // Simulate a native move within the lock.
      expect(document.activeElement).toBe(last);

      const focusSpy = jest.spyOn(first, 'focus');
      expect(tab()).toBe(true);
      focusDocumentEdge();
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(document.activeElement).toBe(first);

      expect(tab(true)).toBe(true);
      focusDocumentEdge(true);
      expect(document.activeElement).toBe(last);
    });

    it('continues past an outside tab stop interleaved with the locked stops', () => {
      const { container } = render(
        <>
          <section>
            <button tabIndex={1}>A</button>
            <button tabIndex={3}>C</button>
          </section>
          <button tabIndex={2}>B</button>
        </>,
      );
      const [first, last, outside] = container.querySelectorAll('button');
      lock(container.querySelector('section'));
      first.focus();
      tab();
      outside.focus();
      expect(document.activeElement).toBe(last);
      tab(true);
      outside.focus();
      expect(document.activeElement).toBe(first);
    });

    function renderStoppedTab() {
      const { container } = render(
        <>
          <section onKeyDown={event => event.stopPropagation()}>
            <button>First</button>
            <button>Last</button>
          </section>
          <button>Outside</button>
        </>,
      );
      const [first, last, outside] = container.querySelectorAll('button');
      lock(container.querySelector('section'));
      last.focus();
      return { first, last, outside };
    }

    it('wraps when a child stops propagation without canceling Tab', () => {
      const { first, last, outside } = renderStoppedTab();
      expect(tab()).toBe(true);
      outside.focus();
      expect(document.activeElement).toBe(first);
      expect(tab(true)).toBe(true);
      focusDocumentEdge(true);
      expect(document.activeElement).toBe(last);
    });

    it('keeps focus restoration independent of a canceled Tab', () => {
      const { last, outside } = renderStoppedTab();
      let focusDuringKeyDown: Element | null = null;
      last.addEventListener(
        'keydown',
        event => {
          outside.focus();
          focusDuringKeyDown = document.activeElement;
          event.preventDefault();
        },
        { once: true },
      );
      expect(tab()).toBe(false);
      expect(focusDuringKeyDown).toBe(last);
      outside.focus();
      expect(document.activeElement).toBe(last);
    });

    it('respects canceled, composing and non-Tab key events', async () => {
      const { container } = render(
        <button
          onKeyDown={event => {
            if (event.shiftKey) event.preventDefault();
          }}
        >
          Only
        </button>,
      );
      lock(container);
      const button = container.querySelector('button');
      const count = document.body.childElementCount;
      expect(tab(true)).toBe(false);
      button.addEventListener('keydown', event => event.preventDefault(), {
        once: true,
      });
      expect(tab()).toBe(false);
      await waitFor(() => expect(document.body.childElementCount).toBe(count));
      fireEvent.keyDown(button, { key: 'Tab', isComposing: true });
      fireEvent.keyDown(button, { key: 'ArrowDown' });
      expect(document.body.childElementCount).toBe(count);
      expect(document.activeElement).toBe(button);
    });

    it('cleans up a pending Tab when a nested lock closes or navigation never runs', async () => {
      const outer = render(<button>Outer</button>);
      const inner = render(<button>Inner</button>);
      const count = document.body.childElementCount;
      lock(outer.container);
      lock(inner.container);
      tab();
      focusDocumentEdge();
      expect(document.activeElement).toBe(inner.container.firstElementChild);
      tab();
      unlocks.pop()();
      focusDocumentEdge();
      expect(document.activeElement).toBe(outer.container.firstElementChild);
      tab();
      await waitFor(() => expect(document.body.childElementCount).toBe(count));
      tab();
      unlocks.pop()();
      expect(document.body.childElementCount).toBe(count);
    });
  });

  describe('useLockFocus', () => {
    const TestComponent: React.FC<{ lock: boolean }> = ({ lock }) => {
      const elementRef = useRef<HTMLDivElement>(null);
      useLockFocus(lock, () => elementRef.current);

      return (
        <>
          <button data-testid="outer-button">Outer</button>
          <div ref={elementRef} data-testid="focus-container" tabIndex={0}>
            <input key="input1" data-testid="input1" />
            <button key="button1" data-testid="button1">
              Button
            </button>
          </div>
        </>
      );
    };

    it('should restore focus to range when focusing other elements', () => {
      const { getByTestId } = render(<TestComponent lock={true} />);

      const focusContainer = getByTestId('focus-container');
      const input1 = getByTestId('input1') as HTMLInputElement;

      // Should focus to first focusable element after lock
      expect(document.activeElement).toBe(focusContainer);

      // Focus inside container first
      input1.focus();
      expect(document.activeElement).toBe(input1);

      // Focus outer button
      const outerButton = getByTestId('outer-button') as HTMLButtonElement;
      outerButton.focus();
      expect(document.activeElement).toBe(input1);
    });

    it('should retry lock once when element is filled after lock starts', async () => {
      const DelayedElementComponent: React.FC = () => {
        const elementRef = useRef<HTMLDivElement>(null);
        const [element, setElement] = useState<HTMLDivElement | null>(null);

        useLockFocus(true, () => element);

        useEffect(() => {
          setElement(elementRef.current);
        }, []);

        return (
          <>
            <button data-testid="outer-button">Outer</button>
            <div ref={elementRef} data-testid="focus-container" tabIndex={0}>
              <input key="input1" data-testid="input1" />
              <button key="button1" data-testid="button1">
                Button
              </button>
            </div>
          </>
        );
      };

      const { getByTestId } = render(<DelayedElementComponent />);

      const focusContainer = getByTestId('focus-container');

      await waitFor(() => {
        expect(document.activeElement).toBe(focusContainer);
      });
    });
  });

  it('ignoreElement should allow focus on ignored elements', () => {
    let capturedIgnoreElement: ((ele: HTMLElement) => void) | null = null;

    const TestComponent: React.FC = () => {
      const elementRef = useRef<HTMLDivElement>(null);
      const [ignoreElement] = useLockFocus(true, () => elementRef.current);

      if (ignoreElement && !capturedIgnoreElement) {
        capturedIgnoreElement = ignoreElement;
      }

      return (
        <>
          <button data-testid="ignored-button">Ignored</button>
          <div ref={elementRef} data-testid="focus-container" tabIndex={0}>
            <input key="input1" data-testid="input1" />
          </div>
        </>
      );
    };

    const { getByTestId } = render(<TestComponent />);

    const ignoredButton = getByTestId('ignored-button');

    // Mark the button as ignored
    if (capturedIgnoreElement) {
      capturedIgnoreElement(ignoredButton);
    }

    // Shift+Tab from the start of the lock can reach the preceding ignored button.
    const focusContainer = getByTestId('focus-container');
    focusContainer.focus();
    expect(
      fireEvent.keyDown(focusContainer, { key: 'Tab', shiftKey: true }),
    ).toBe(true);
    ignoredButton.focus();
    expect(document.activeElement).toBe(ignoredButton);
  });
});
