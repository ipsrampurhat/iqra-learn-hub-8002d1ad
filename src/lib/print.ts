/** PVC ID card size; keep in sync with --id-card-w/h in src/styles.css. */
export const ID_CARD_SIZE = { width: "3.63in", height: "2.37in" } as const;

/** Prints the #print-surface card on one PVC ID card-sized page. */
export function printIdCard() {
  const style = document.createElement("style");
  style.textContent = `@page { size: ${ID_CARD_SIZE.width} ${ID_CARD_SIZE.height}; margin: 0; }`;
  document.head.appendChild(style);
  document.documentElement.classList.add("print-id-card");
  const cleanup = () => {
    style.remove();
    document.documentElement.classList.remove("print-id-card");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}
