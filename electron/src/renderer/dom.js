/** Builds an element. Text is always set as text, never as HTML. */
export function el(tag, properties = {}, ...children) {
  const { style, ...rest } = properties;
  const element = Object.assign(document.createElement(tag), rest);
  if (style) Object.assign(element.style, style);
  element.append(...children.filter((child) => child !== null && child !== undefined));
  return element;
}

const shapes = {
  play: ['0 0 12 12', 'M2 1.2v9.6c0 .6.6.9 1.1.6l7.9-4.8c.5-.3.5-.9 0-1.2L3.100.6C2.600.3 2 .6 2 1.200z'],
  pause: ['0 0 12 12', 'M2 1h2.800v10H2zM7.200 1H10v10H7.200z'],
  playCircle: ['0 0 24 24', 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM9.500 7.300c0-.6.6-.9 1.100-.6l7 4.500c.5.3.5 1 0 1.300l-7 4.500c-.5.3-1.100 0-1.100-.6z'],
  replay: ['0 0 24 24', 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 5.500a6 6 0 1 1-6 6h1.700A4.300 4.300 0 1 0 12 8.200v2.300L8.200 7.400 12 4.300z'],
  warning: ['0 0 24 24', 'M10.300 3 1.300 19c-.7 1.300.2 3 1.700 3h18c1.500 0 2.400-1.700 1.700-3l-9-16c-.8-1.300-2.600-1.300-3.400 0zM11 8.500h2v7h-2zM11 17h2v2h-2z'],
};

export function icon(name, className = '') {
  const [viewBox, d] = shapes[name];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', d);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
