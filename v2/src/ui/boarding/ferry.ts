// Local origin at the bow's waterline. Cache the painted decks at double
// resolution so the rigging stays crisp as the ferry approaches.
export function paintFerry(): HTMLCanvasElement {
  const hull = document.createElement('canvas');
  hull.width = 512;
  hull.height = 360;
  const c = hull.getContext('2d')!;
  c.scale(2, 2);
  c.translate(26, 174);
  const white = '#fff6d8', shade = '#c3b797', blue = '#163f4c', red = '#d93f1f';
  function fill(color: string | CanvasGradient, d: string) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
  function line(color: string, width: number, d: string) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  }

  // Radio mast, stays, funnels and the sun deck.
  line('#173e4b99', .85, 'M24-95 84-149 155-100M84-149 106-100');
  fill(white, 'M71-96 79-134 85-134 86-96Z');
  line(white, 1.6, 'M79-102 86-169M66-141H98M73-151H95M69-141 77-132M95-141 83-132');
  for (const x of [112, 144]) {
    c.save();
    c.translate(x, -101);
    fill('#8d2819', 'M-7 3 -2-17 15-18 20 2Z');
    fill(red, 'M4 2 5-17 15-18 20 2Z');
    fill(blue, 'M-3-15 -2-20 15-21 16-16Z');
    line('#ffc270', 1.8, 'M4-11 16-12');
    c.restore();
  }
  fill('#ab3923', 'M31-93 181-107 202-103 161-94Z');
  fill('#ffe2a1', 'M41-95 197-103 203-84 61-77Z');
  fill('#824523', 'M66-90 195-101 196-94 79-83Z');
  for (let i = 0; i < 13; i++) {
    const x = 80 + i * 9.5, y = -92 - i * .84;
    line(white, 1.7, 'M' + x + ' ' + y + 'v15');
  }
  // Bridge and shaded front windows.
  fill(white, 'M25-75 29-96 105-96 117-91 120-72Z');
  fill(shade, 'M27-94 94-92 95-72 26-73Z');
  fill('#ff682a', 'M21-94 42-101 92-101 122-94 91-91Z');
  fill(red, 'M22-94 91-91 121-94 119-91 91-88 22-91Z');
  fill(blue, 'M31-90 93-87 93-77 30-80ZM97-87 115-89 115-79 97-77Z');
  line('#8baaad', 2, 'M33-87 90-84');
  for (let i = 1; i < 8; i++) {
    line(white, 1.8, 'M' + (29 + i * 11) + ' -90v14');
  }
  fill(white, 'M4-69 18-77 89-76 211-95 214-85 194-78 194-64 94-41 5-49Z');
  fill('#c6b492', 'M4-69 85-66 77-40 5-49Z');
  line('#e7995a', 1.4, 'M4-69 85-66 211-87');
  fill(blue, 'M9-66 77-64 74-51 6-53Z');
  for (let i = 0; i < 6; i++) {
    line('#eadcbd', 2.6, 'M' + (17 + i * 11) + ' -67l-3 16');
  }
  fill('#feeabe', 'M82-62 209-83 214-66 80-35Z');
  for (let i = 0; i < 14; i++) {
    const x = 87 + i * 8.7, y = -63 - i * 1.42;
    c.fillStyle = i % 4 === 1 ? '#34606a' : blue;
    c.fillRect(x, y, 6.1, 11.8 - i * .24);
    c.fillStyle = '#7a9592';
    c.fillRect(x, y + 1, 5, 1);
  }

  // Sunlit hull, red waterline and wraparound rails.
  const gloss = c.createLinearGradient(-18, 0, 113, 0);
  gloss.addColorStop(0, '#8a9b90');
  gloss.addColorStop(.36, '#e1c194');
  gloss.addColorStop(.68, white);
  gloss.addColorStop(1, '#ffe7ad');
  fill(gloss, 'M-22-51Q64-40 215-73L219-55Q126-18 0 0Z');
  fill('#932417', 'M-5-14Q105-22 218-61L219-53Q124-14 0 0Z');
  fill('#f55421', 'M36-17Q140-32 218-61L217-56Q143-29 35-11Z');
  line('#273e42', 2, 'M4-3Q118-14 218-53');
  line(white, 2.2, 'M-21-51Q50-39 215-73');
  line('#fff0c8', 1, 'M-21-51V-55Q-9-59 8-58M-20-56Q13-51 61-54M113-83 205-98');
  for (let i = 0; i < 13; i++) {
    const x = -16 + i * 6;
    line(white, .9, 'M' + x + ' -55v6M' + (116 + i * 7) + ' ' + (-84 - i * 1.1) + 'v6');
  }
  line(white, 1.3, 'M-11-51V-69M-14-64h6');
  fill(blue, 'M10-34 15-32 21-34 18-27 12-27Z');
  for (let i = 0; i < 9; i++) {
    c.fillStyle = '#634b37';
    c.fillRect(53 + i * 16, -38 - i * 2.3, 2.4, 2.4);
  }
  return hull;
}
