/** Prints the #print-surface card on a standard 85.6 × 54 mm ID card page. */
export function printIdCard() {
  const style = document.createElement("style");
  style.textContent = "@page { size: 85.6mm 54mm; margin: 0; }";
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
