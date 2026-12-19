function getRoot(ele: Node) {
  return ele?.getRootNode?.();
}

/**
 * Check if is in shadowRoot
 */
export function inShadow(ele: Node) {
  const root = getRoot(ele);
  // ShadowRoot constructors differ between windows.
  return root?.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in root;
}

/**
 * Return shadowRoot if possible
 */
export function getShadowRoot(ele: Node): ShadowRoot {
  return inShadow(ele) ? (getRoot(ele) as ShadowRoot) : null;
}
