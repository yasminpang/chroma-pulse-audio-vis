let mic, fft, peakDetect;

let bass = 0, mid = 0, hi = 0;
let sBass = 0, sMid = 0, sHi = 0;

let blobPulse = 0;
let orbPulse = 0;
let beat = false;
let beatCooldown = 0;
let flashAlpha = 0;
let flashTimer = 0;
let paletteIndex = 0;
let paletteTimer = 300;

let orbTrail = [];
let orbX, orbY;

let stars = [];

let rings = [];

const PALETTES = [
  { a: [120,0,255],   b: [0,180,255],  c: [180,0,255]  },  // purple/blue
  { a: [0,200,180],   b: [0,120,255],  c: [100,220,255] }, // teal/cyan
  { a: [180,0,255],   b: [255,80,180], c: [120,0,200]  },  // purple/pink
  { a: [0,150,255],   b: [80,220,200], c: [0,80,200]   },  // blue/aqua
];

let currentPal = 0;
let nextPal = 1;
let palBlend = 0;

function lerpCol(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

function getPalCol(t) {
  let p1 = PALETTES[currentPal];
  let p2 = PALETTES[nextPal];

  function samplePal(pal, t) {
    if (t < 0.5) return lerpCol(pal.a, pal.b, t * 2);
    return lerpCol(pal.b, pal.c, (t - 0.5) * 2);
  }

  let c1 = samplePal(p1, t);
  let c2 = samplePal(p2, t);
  return lerpCol(c1, c2, palBlend);
}

function setup() {
  createCanvas(windowWidth, windowHeight);
  smooth();
  colorMode(RGB, 255);
  frameRate(60);
  orbX = width / 2;
  orbY = height / 2;
  setupAudio();

  for (let i = 0; i < 8; i++) {
    rings.push(makeRing(i));
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function makeRing(i) {
  return {
    radius: 80 + i * 60,
    phase: random(TWO_PI),
    speed: random(0.001, 0.003) * (i % 2 === 0 ? 1 : -1.5),
    thickness: random(0.5, 0.8),
    opacity: random(0.7, 1),
    waveAmp: random(8, 15),
    waveFreq: floor(random(1, 5)),
  };
}

function setupAudio() {
  mic = new p5.AudioIn();
  mic.start();
  fft = new p5.FFT(0.9, 2048);
  fft.setInput(mic);
}

function draw() {
  
  analyseAudio();
  detectBeat();
  updatePalette();

  background(0, 0, 0, 20);

  drawAuraGlow();
  drawRings();
  drawWaveformOrb();
  drawOrbCore();
  drawStars();
  drawHUD();
}

// AUDIO ANALYSER
function analyseAudio() {
  fft.analyze();
  fft.waveform();

  let rawBass = fft.getEnergy("bass");
  let rawMid  = fft.getEnergy("mid");
  let rawHi   = fft.getEnergy("treble");

  sBass = lerp(sBass, rawBass / 255, 0.2);
  sMid  = lerp(sMid,  rawMid  / 255, 0.15);
  sHi   = lerp(sHi,   rawHi   / 255, 0.1);

  bass = rawBass / 255;
  mid  = rawMid  / 255;
  hi   = rawHi   / 255;
}

let bassHistory = [];

let lastBass = 0;

function detectBeat() {
  beatCooldown = max(0, beatCooldown - 1);
  beat = false;

  let bassDelta = bass - lastBass;
  lastBass = bass;

  if (bassDelta > 0.01 && bass > 0.001 && beatCooldown === 0) {
    beat = true;
    blobPulse = 0.001;
    orbPulse = 0.001;
    beatCooldown = 15;
    flashTimer = 40;
    if (paletteTimer > 0) paletteTimer--;
  }
}

function updatePalette() {
  blobPulse = lerp(blobPulse, 0, 0.03);
  orbPulse  = lerp(orbPulse,  0, 0.01);
  flashTimer = max(0, flashTimer - 3);

  palBlend += 0.003;
  if (palBlend >= 1) {
    palBlend = 0;
    currentPal = nextPal;
    nextPal = (nextPal + 1) % PALETTES.length;
  }
}

// ORB GLOW
function drawAuraGlow() {
  let cx = width / 2;
  let cy = height / 2;
  let beatBoost = flashTimer / 40; 
  let minR = 20;
  let maxR = minR + sBass * 450 + beatBoost * 130; 
  let pts = 40;
  noStroke();
  for (let r = maxR; r > minR; r -= 18) {
    let t = (r - minR) / (maxR - minR);
    let [red, grn, blu] = getPalCol(frameCount * 0.002);
    let alpha = (1 - t) * min(200, 100 + beatBoost * 150);
    fill(red, grn, blu, alpha);
    beginShape();
    for (let i = 0; i <= pts; i++) {
      let angle = (i / pts) * TWO_PI;
      let noiseVal = noise(
        cos(angle) * 2 + 10,
        sin(angle) * 2 + 10,
        frameCount * 0.01 + r * 0.001
      );
      let warp = map(noiseVal, 0, 1, 0.7, 1.3);
      curveVertex(cx + cos(angle) * r * warp, cy + sin(angle) * r * warp);
    }
    endShape(CLOSE);
  }
}

// ROTATING RINGS
function drawRings() {
  let cx = width / 2;
  let cy = height / 2;
  let wave = fft.waveform();

  for (let ri = 0; ri < rings.length; ri++) {
    let ring = rings[ri];
    ring.phase += ring.speed * (1 * 0.4);

    let baseR = ring.radius * (0.8 + sBass * 0.4) + blobPulse * 20;
    let pts = 130;
    let [red, grn, blu] = getPalCol(ri / rings.length);
    let alpha = ring.opacity * 180 * (0.4 + sMid * 0.8);

    noFill();
    stroke(red, grn, blu, alpha);
    strokeWeight(ring.thickness * (1 + sHi * 2));

    beginShape();
    for (let i = 0; i <= pts; i++) {
      let angle = (i / pts) * TWO_PI + ring.phase;

      // waveform index mapped around the ring
      let wIdx = floor((i / pts) * wave.length);
      let wVal = wave[wIdx] || 0;

      // noise warp
      let noiseVal = noise(
        cos(angle) * 1.2 + ri * 0.5,
        sin(angle) * 1.2 + ri * 0.5,
        frameCount * 0.008
      );
      
      let warp = map(noiseVal, 0, 1, 0.88, 1.12);

      let r = baseR * warp + wVal * ring.waveAmp * (1 + sMid * 2);
      curveVertex(cx + cos(angle) * r, cy + sin(angle) * r);
    }
    endShape(CLOSE);
  }
  noStroke();
}

//WAVEFORMS - ORBS
function drawWaveformOrb() {
  let cx = width / 2;
  let cy = height / 2;
  let wave = fft.waveform();
  let baseR = 120 + sBass * 80;
  let pts = 256;

  // outer wave
   noFill();
  for (let layer = 0; layer < 3; layer++) {
    let [red, grn, blu] = getPalCol(layer / 3 + frameCount * 0.001);
    stroke(red, grn, blu, 180 - layer * 60);
    strokeWeight(1 - layer * 0.2);

    beginShape();
    for (let i = 0; i <= pts; i++) {
      let angle = (i / pts) * TWO_PI - HALF_PI;
      let wIdx = floor((i % pts) / pts * wave.length);
      let wVal = wave[wIdx] || 0;
      let seamBlend = sin((i / pts) * PI);
      wVal *= seamBlend;

      let r = (baseR + layer * 18) + blobPulse * 50 + wVal * (60 + sBass * 80);
      vertex(cx + cos(angle) * r, cy + sin(angle) * r);
    }
  }
  noStroke();
}

// CENTRE ORB
function drawOrbCore() {
  let cx = width / 2;
  let cy = height / 2;
  let coreR = 20 + sBass * 10 + orbPulse * 60;
  let pts = 60;

  noStroke();

  // glow layers
  for (let r = coreR * 4; r > 0; r -= 2) { 
    let t = r / (coreR * 4);
    let [red, grn, blu] = getPalCol(0.0);
    fill(red, grn, blu, (1 - t) * 25);
    ellipse(cx, cy, r * 2, r * 2);
  }
}

// STARS
function spawnStars() {
  if (beat) {
    for (let i = 0; i < 40; i++) {
      stars.push({
        x: width / 2,
        y: height / 2,
        vx: random(-15, 15),
        vy: random(-15, 15),
        size: random(2, 7),
        life: 1.5,
        colT: random(1),
      });
    }
  }
}

function drawStars() {
  spawnStars();
  for (let i = stars.length - 1; i >= 0; i--) {
    let s = stars[i];
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.98;
    s.vy *= 0.98;
    s.life -= 0.02;

    if (s.life <= 0) { stars.splice(i, 1); continue; }

    let [red, grn, blu] = getPalCol(s.colT);
    noStroke();
    fill(red, grn, blu, s.life * 255);
    
    let r1 = s.size;
    let r2 = s.size * 0.4;
    beginShape();
    for (let p = 0; p < 8; p++) {
      let angle = (p / 8) * TWO_PI - HALF_PI;
      let r = p % 2 === 0 ? r1 : r2;
      vertex(s.x + cos(angle) * r, s.y + sin(angle) * r);
    }
    endShape(CLOSE);
  }
}

// HUD
function drawHUD() {
  let barY = height - 24;
  let barW = width / 3 - 10;

  noStroke();
  let [br, bg, bb] = getPalCol(0.1);
  fill(br, bg, bb, 160);
  rect(5, barY, barW * sBass, 4);

  let [mr, mg, mb] = getPalCol(0.5);
  fill(mr, mg, mb, 160);
  rect(width / 3 + 5, barY, barW * sMid, 4);

  let [hr, hg, hb] = getPalCol(0.85);
  fill(hr, hg, hb, 160);
  rect(width * 2 / 3 + 5, barY, barW * sHi, 4);

  fill(255, 255, 255, 80);
  textSize(9);
  textFont('monospace');
  textAlign(LEFT);
  text('BASS', 5, barY - 4);
  text('MID', width / 3 + 5, barY - 4);
  text('HI', width * 2 / 3 + 5, barY - 4);
}