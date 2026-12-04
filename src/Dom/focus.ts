import { useEffect, useRef, useState } from 'react';
import type { DependencyList } from 'react';
import { tabbable } from 'tabbable';
import isVisible from './isVisible';
import useId from '../hooks/useId';

type DisabledElement =
  | HTMLLinkElement
  | HTMLInputElement
  | HTMLFieldSetElement
  | HTMLButtonElement
  | HTMLOptGroupElement
  | HTMLOptionElement
  | HTMLSelectElement
  | HTMLTextAreaElement;

function focusable(node: HTMLElement, includePositive = false): boolean {
  if (isVisible(node)) {
    const nodeName = node.nodeName.toLowerCase();
    const isFocusableElement =
      // Focusable element
      ['input', 'select', 'textarea', 'button'].includes(nodeName) ||
      // Editable element
      node.isContentEditable ||
      // Anchor with href element
      (nodeName === 'a' && !!node.getAttribute('href'));

    // Get tabIndex
    const tabIndexAttr = node.getAttribute('tabindex');
    const tabIndexNum = Number(tabIndexAttr);

    // Parse as number if validate
    let tabIndex: number = null;
    if (tabIndexAttr && !Number.isNaN(tabIndexNum)) {
      tabIndex = tabIndexNum;
    } else if (isFocusableElement && tabIndex === null) {
      tabIndex = 0;
    }

    // Block focusable if disabled
    if (isFocusableElement && (node as DisabledElement).disabled) {
      tabIndex = null;
    }

    return (
      tabIndex !== null && (tabIndex >= 0 || (includePositive && tabIndex < 0))
    );
  }

  return false;
}

export function getFocusNodeList(node: HTMLElement, includePositive = false) {
  const res = [...node.querySelectorAll<HTMLElement>('*')].filter(child => {
    return focusable(child, includePositive);
  });
  if (focusable(node, includePositive)) {
    res.unshift(node);
  }
  return res;
}

export interface InputFocusOptions extends FocusOptions {
  cursor?: 'start' | 'end' | 'all';
}

// Used for `rc-input` `rc-textarea` `rc-input-number`
/**
 * Focus element and set cursor position for input/textarea elements.
 */
export function triggerFocus(
  element?: HTMLElement,
  option?: InputFocusOptions,
) {
  if (!element) return;

  element.focus(option);

  // Selection content
  const { cursor } = option || {};
  if (
    cursor &&
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement)
  ) {
    const len = element.value.length;

    switch (cursor) {
      case 'start':
        element.setSelectionRange(0, 0);
        break;

      case 'end':
        element.setSelectionRange(len, len);
        break;

      default:
        element.setSelectionRange(0, len);
    }
  }
}

// ======================================================
// ==                    Lock Focus                    ==
// ======================================================
let lastFocusElement: HTMLElement | null = null;
let focusElements: HTMLElement[] = [];
// Map stable ID to lock element
const idToElementMap = new Map<string, HTMLElement>();
// Map stable ID to ignored element
const ignoredElementMap = new Map<string, HTMLElement | null>();

function getLastElement() {
  return focusElements[focusElements.length - 1];
}

function isIgnoredElement(element: Element | null): boolean {
  const lastElement = getLastElement();

  if (element && lastElement) {
    // Find the ID that maps to the last element
    let lockId: string | undefined;
    for (const [id, ele] of idToElementMap.entries()) {
      if (ele === lastElement) {
        lockId = id;
        break;
      }
    }

    const ignoredEle = ignoredElementMap.get(lockId);
    return (
      !!ignoredEle && (ignoredEle === element || ignoredEle.contains(element))
    );
  }

  return false;
}

let tabGuard: {
  element: HTMLSpanElement;
  event: KeyboardEvent;
  timer: number;
} | null = null;

function removeTabGuard() {
  if (tabGuard) {
    window.clearTimeout(tabGuard.timer);
    tabGuard.element.remove();
    tabGuard = null;
  }
}

function syncFocus() {
  const lastElement = getLastElement();
  const { activeElement } = document;

  // A handler can move focus itself while keydown is still being dispatched.
  let guard: HTMLSpanElement | null = null;
  if (tabGuard && tabGuard.event.eventPhase === Event.NONE) {
    if (!tabGuard.event.defaultPrevented) guard = tabGuard.element;
    removeTabGuard();
  }

  // If current focus is on an ignored element, don't force it back
  if (activeElement !== guard && isIgnoredElement(activeElement)) {
    return;
  }

  if (
    lastElement &&
    (activeElement === guard || !lastElement.contains(activeElement))
  ) {
    if (guard) {
      // At the document edge, wrap within the lock. An outside stop can also
      // occur between two locked stops when positive tab indexes are interleaved.
      const scope = activeElement === guard ? lastElement : document.body;
      const stops = tabbable(scope, { includeContainer: true });
      if (guard.tabIndex > 0) stops.reverse();
      const inside = (node: Element) => lastElement.contains(node);
      const index = stops.indexOf(activeElement as HTMLElement);
      const target = stops.slice(index + 1).find(inside) ?? stops.find(inside);
      if (target) {
        target.focus({ preventScroll: true });
        return;
      }
    }
    const focusableList = getFocusNodeList(lastElement);

    const matchElement = focusableList.includes(lastFocusElement as HTMLElement)
      ? lastFocusElement
      : focusableList[0];

    matchElement?.focus({ preventScroll: true });
  } else {
    lastFocusElement = activeElement as HTMLElement;
  }
}

function onWindowKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.isComposing || e.defaultPrevented) return;

  removeTabGuard();
  // Give native Tab navigation a document target before it reaches browser chrome.
  const guard = document.createElement('span');
  // A leading 1 precedes other positive tab stops. A trailing 0 follows all stops.
  guard.tabIndex = e.shiftKey ? 1 : 0;
  guard.style.cssText =
    'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  if (e.shiftKey) {
    document.body.prepend(guard);
  } else {
    document.body.append(guard);
  }
  // Some key handlers suppress navigation without moving focus.
  tabGuard = {
    element: guard,
    event: e,
    timer: window.setTimeout(removeTabGuard, 0),
  };
}

/**
 * Lock focus in the element.
 * It will force back to the first focusable element when focus leaves the element.
 * @param id - A stable ID for this lock instance
 */
export function lockFocus(element: HTMLElement, id: string): VoidFunction {
  if (element) {
    // Store the mapping between ID and element
    idToElementMap.set(id, element);

    // Refresh focus elements
    focusElements = focusElements.filter(ele => ele !== element);
    focusElements.push(element);

    // Just add event since it will de-duplicate
    window.addEventListener('focusin', syncFocus);
    // Prepare the guard even when a child stops propagation.
    window.addEventListener('keydown', onWindowKeyDown, true);
    syncFocus();
  }

  // Always return unregister function
  return () => {
    lastFocusElement = null;
    focusElements = focusElements.filter(ele => ele !== element);
    idToElementMap.delete(id);
    ignoredElementMap.delete(id);
    if (focusElements.length === 0) {
      removeTabGuard();
      window.removeEventListener('focusin', syncFocus);
      window.removeEventListener('keydown', onWindowKeyDown, true);
    }
  };
}

/**
 * Retry an effect until it reports ready.
 * When `ready` is `false`, it will schedule one more effect cycle and call `func` again
 * with the next `retryTimes`.
 */
type RetryEffectResult = readonly [
  clearFunc: VoidFunction | undefined,
  ready: boolean,
];

function useRetryEffect(
  func: (retryTimes: number) => RetryEffectResult,
  deps: DependencyList,
): void {
  /* eslint-disable react-hooks/exhaustive-deps */
  const retryTimesRef = useRef(0);
  const [retryMark, setRetryMark] = useState(0);

  useEffect(() => {
    retryTimesRef.current = 0;
  }, deps);

  useEffect(() => {
    const [clearFn, ready] = func(retryTimesRef.current);

    if (!ready) {
      retryTimesRef.current += 1;
      setRetryMark(count => count + 1);
    }

    return clearFn;
  }, [...deps, retryMark]);
  /* eslint-enable react-hooks/exhaustive-deps */
}

/**
 * Lock focus within an element.
 * When locked, focus will be restricted to focusable elements within the specified element.
 * If multiple elements are locked, only the last locked element will be effective.
 * @returns A function to mark an element as ignored, which will temporarily allow focus on that element even if it's outside the locked area.
 */
export function useLockFocus(
  lock: boolean,
  getElement: () => HTMLElement | null,
): [ignoreElement: (ele: HTMLElement) => void] {
  const id = useId();
  const getElementRef = useRef(getElement);

  getElementRef.current = getElement;

  const lockEffect = (retryTimes: number): RetryEffectResult => {
    if (!lock) {
      return [undefined, true];
    }

    const element = getElementRef.current();
    if (element) {
      return [lockFocus(element, id), true];
    }

    return [undefined, retryTimes >= 1];
  };

  useRetryEffect(lockEffect, [id, lock]);

  const ignoreElement = (ele: HTMLElement) => {
    if (ele) {
      // Set the ignored element using stable ID
      ignoredElementMap.set(id, ele);
    }
  };

  return [ignoreElement];
}
