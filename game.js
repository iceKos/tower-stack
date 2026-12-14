'use strict';

const { roundCount: ROUND_COUNT, roundMs: ROUND_MS, floorHeight: FLOOR_HEIGHT,
  baseWidth: BASE_WIDTH, dropMs: DROP_MS } = stackRules;
const PERFECT_EFFECT_MS = 760;
const DROP_DISTANCE = 132;
const SITES = [
  { id: 'city', name: 'Garden City', file: 'city.jpg', sky: '#4accfe' },
  { id: 'harbor', name: 'Sunset Marina', file: 'harbor.jpg', sky: '#f0a8b4' },
  { id: 'night', name: 'Neon Skyline', file: 'night.jpg', sky: '#080755' },
].map(site => ({ ...site, image: new Image() }));

const gameSurface = document.querySelector('.game');
const canvas = document.querySelector('#site');
const canvas3d = document.querySelector('#site-3d');
const context = canvas.getContext('2d');
const action = document.querySelector('#action');
const hint = document.querySelector('#hint');
const floorsLabel = document.querySelector('#floors');
const roundLabel = document.querySelector('#round');
const siteName = document.querySelector('#site-name');
const timer = document.querySelector('#timer');
const matchTotalLabel = document.querySelector('#match-total');
const bestLabel = document.querySelector('#best');
const feedback = document.querySelector('#feedback');
const audio = createTowerAudio(document.querySelector('#sound'));
const altitude = document.querySelector('#altitude');
const streak = document.querySelector('#streak');
const chain = document.querySelector('#chain');
const postcard = document.querySelector('#postcard');
const particles = document.querySelector('#particles');
const fx = particles.getContext('2d');
const summary = document.querySelector('#summary');
const summaryTitle = document.querySelector('#summary-title');
const summaryScore = document.querySelector('#summary-score');
const summaryTotal = document.querySelector('#summary-total');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const partyResults = document.querySelector('#party-results');
const resultBack = document.querySelector('#result-back');
const resultExit = document.querySelector('#result-exit');
const resultExitStatus = document.querySelector('#result-exit-status');
const matchStats = document.querySelector('#match-stats');
const resultYourScore = document.querySelector('#result-your-score');
const resultBest = document.querySelector('#result-best');
const resultRows = document.querySelector('#result-rows');

let best = readBest();
let round = 1;
let total = 0;
let combo = { streak: 0, bonus: 0 };
let deadline = 0;
let phase = 'ready';
let tower;
let motion;
let falling;
let scraps = [];
let perfectEffect;
let impact;
let reveal;
let skyFrame = -1;
let lastFrame = 0;
let camera = 0;
let width = 0;
let height = 0;
let pixels = 1;
let wasLow = false;
let remainingSeconds = 90;
let partyRoom = null;
let partyStart = 0;
let partyEnd = 0;
let activeSite = SITES[0];
let renderer3d;
let sceneDirty = true;
let backdropSite;
let backdropCamera;

const lobbyArt = new Image();
lobbyArt.src = './assets/lobby.webp';
for (const image of [...SITES.map(site => site.image), lobbyArt]) {
  image.addEventListener('load', () => { sceneDirty = true; });
}

function loadSite(site) {
  if (site && !site.image.src) site.image.src = './assets/' + site.file;
}

function readBest() {
  try {
    const stored = Number(localStorage.getItem('tower-stack-best'));
    return Number.isSafeInteger(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

function recordBest(score) {
  const saved = readBest();
  best = Math.max(best, saved, score);
  bestLabel.textContent = `PERSONAL BEST ${best}`;
  if (best <= saved) return;
  try {
    localStorage.setItem('tower-stack-best', String(best));
  } catch {
    // A browser can block storage when the prototype is opened as a file.
  }
}

function setPhase(next, buttonText, instructions = '') {
  if (next !== phase) sceneDirty = true;
  phase = next;
  gameSurface.dataset.phase = next;
  if (next === 'summary' || next === 'party-wait') {
    towerStudio.postcard(postcard, activeSite, tower, lobbyArt);
  }
  if (action.textContent !== buttonText) action.textContent = buttonText;
  hint.textContent = instructions;
  action.setAttribute('aria-disabled', String(['dropping', 'drop-request', 'room', 'countdown', 'party-wait'].includes(next)));
  const matchResults = next === 'party-results';
  action.hidden = matchResults;
  resultExit.hidden = !matchResults;
  if (!matchResults) resultExitStatus.textContent = '';
  matchStats.hidden = !matchResults;
  summary.classList.toggle('match-results', matchResults);
  gameSurface.classList.toggle('solo-playing', !partyRoom && ['moving', 'dropping'].includes(next));
}

function updateFloors(count = tower.length - 1, matchTotal = total + count + combo.bonus) {
  floorsLabel.textContent = `YOU · ${count} ${count === 1 ? 'FLOOR' : 'FLOORS'}`;
  altitude.textContent = (count * 4) + ' m';
  streak.textContent = 'Combo ×' + combo.streak;
  chain.style.setProperty('--fill', Math.min(100, combo.streak * 10) + '%');
  if (count && !reduceMotion.matches) {
    floorsLabel.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 240);
  }
  matchTotalLabel.textContent = `MATCH TOTAL ${matchTotal}`;
}

function reportPartyFloor(done = false) {
  if (partyRoom.naka) return;
  const shape = stackRules.encodeStory(tower.at(-1));
  party.report(round, tower.length - 1, done, shape, roundElapsed(performance.now()));
}

function roundElapsed(now) {
  return Math.max(0, Math.min(ROUND_MS, Math.round(now - deadline + ROUND_MS)));
}

function updateClock(seconds) {
  if (seconds !== remainingSeconds) {
    remainingSeconds = seconds;
    timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (seconds > 0 && seconds <= 3) audio.play('tick');
  }
  const low = seconds <= 10;
  if (low !== wasLow) {
    timer.classList.toggle('urgent', low);
    wasLow = low;
  }
}

function prepareRound(now) {
  activeSite = SITES[round - 1];
  loadSite(activeSite);
  sceneDirty = true;
  gameSurface.dataset.site = activeSite.id;
  siteName.textContent = activeSite.name;
  tower = [stackRules.foundation];
  combo = { streak: 0, bonus: 0 };
  camera = 0;
  impact = reveal = null;
  fx.clearRect(0, 0, particles.width, particles.height);
  scraps = [];
  falling = null;
  perfectEffect = null;
  summary.hidden = true;
  partyResults.hidden = true;
  feedback.textContent = '';
  roundLabel.textContent = `ROUND ${round} / ${ROUND_COUNT}`;
  updateFloors();
  updateClock(90);
  nextFloor(now);
}

function nextFloor(now) {
  motion = { ...stackRules.nextFloor(tower, round), started: now, elapsed: 0 };
  motion.x = stackRules.positionAt(motion, 0);
}

function startRound(now, finishAt = now + ROUND_MS) {
  audio.start();
  prepareRound(now);
  deadline = finishAt;
  setPhase('moving', 'DROP');
  loadSite(SITES[round]);
}

function pressAction() {
  const now = performance.now();
  if (phase === 'ready') {
    startRound(now);
    return;
  }
  if (phase === 'summary') {
    if (round === ROUND_COUNT) {
      round = 1;
      total = 0;
    } else {
      round++;
    }
    startRound(now);
    return;
  }
  if (phase !== 'moving') return;
  if (now >= deadline) {
    updateClock(0);
    endRound('Time’s up!');
    return;
  }
  if (partyRoom?.naka) {
    void dropForNaka(now);
    return;
  }
  falling = { ...motion, started: now };
  if (partyRoom) party.rememberDrop(round, falling.x, roundElapsed(now));
  audio.play('drop');
  setPhase('dropping', 'DROP');
}

async function dropForNaka(now) {
  const request = party.drop(round, tower.length, motion.elapsed);
  if (!request) return;
  const drop = { ...motion, started: now };
  falling = drop;
  audio.play('drop');
  setPhase('drop-request', 'DROP');
  const placement = await request;
  if (phase !== 'drop-request' || falling !== drop) return;
  if (!placement) {
    falling = null;
    setPhase('moving', 'DROP');
    return;
  }
  drop.nextAt = partyStart + placement.nextAt - partyRoom.start;
  setPhase('dropping', 'DROP');
}

function settleFloor(now) {
  const top = tower.at(-1);
  const { x, width: floorWidth, artLeft, y, nextAt } = falling;
  const { story, left, right, perfect } = stackRules.land(top, x);
  combo = stackRules.advanceCombo(combo, perfect);
  if (!story) {
    scraps.push({ x, width: floorWidth, artLeft, y, started: now, direction: Math.sign(x - top.x) });
    endRound('Missed the tower!', 'miss');
    return;
  }

  tower.push(story);
  impact = { started: now, x: story.x, width: story.width, y, streak: combo.streak, cut: x < top.x ? -1 : 1 };
  audio.play(perfect ? 'perfect' : 'land', story.width / BASE_WIDTH, combo.streak);
  if (perfect) {
    feedback.textContent = combo.streak >= 2 ? `PERFECT ×${combo.streak} · +1 BONUS` : 'PERFECT!';
    if (combo.streak >= 5) feedback.textContent = (combo.streak >= 10 ? 'SKY HIGH!' : 'AMAZING!') + ' ×' + combo.streak + ' · +1';
    if (!reduceMotion.matches) feedback.animate([{ scale: '0.72', opacity: 0 }, { scale: '1.08', offset: .5 }, { scale: '1', opacity: 1 }], 230);
    perfectEffect = { x: top.x, y: -y - FLOOR_HEIGHT, width: top.width, started: now };
  } else {
    feedback.textContent = '';
    if (!reduceMotion.matches) {
      const direction = x < top.x ? -1 : 1;
      scraps.push({
        x: direction < 0 ? x : right,
        width: Math.abs(x - top.x),
        artLeft: direction < 0 ? artLeft : artLeft + right - x,
        y,
        started: now,
        direction,
      });
    }
  }
  falling = null;
  updateFloors();

  if (now >= deadline) {
    updateClock(0);
    endRound('Time’s up!');
    return;
  }
  if (partyRoom) reportPartyFloor();
  nextFloor(nextAt ?? now);
  setPhase('moving', 'DROP');
}

function endRound(reason, cue = 'finish') {
  audio.play(cue);
  reveal = { started: performance.now(), missed: cue === 'miss' };
  const count = tower.length - 1;
  if (partyRoom) {
    reportPartyFloor(true);
    showPartyWait(reason, count);
    return;
  }
  total += count + combo.bonus;
  const final = round === ROUND_COUNT;
  if (final) recordBest(total);
  falling = null;
  perfectEffect = null;
  feedback.textContent = '';
  summaryTitle.textContent = final ? 'Tower complete!' : reason;
  summaryScore.textContent = roundScoreText(count);
  summaryTotal.textContent = final ? `${total} total · Personal best ${best}` : `${total} total so far`;
  summary.hidden = false;
  setPhase('summary', final ? 'PLAY AGAIN' : 'NEXT ROUND');
  summary.focus({ preventScroll: true });
}

function showPartyWait(reason, count) {
  falling = null;
  perfectEffect = null;
  feedback.textContent = '';
  summaryTitle.textContent = reason;
  summaryScore.textContent = roundScoreText(count);
  summaryTotal.textContent = 'Waiting for the other builders…';
  summary.hidden = false;
  setPhase('party-wait', 'WAITING');
}

function roundScoreText(count, bonus = combo.bonus) {
  const floors = `${count} ${count === 1 ? 'floor' : 'floors'} this round`;
  return bonus ? `${floors} · +${bonus} combo bonus` : floors;
}

function restoreTower(recovery, player, now) {
  combo = { streak: player.streak ?? 0, bonus: player.bonus ?? 0 };
  if (recovery.tower) {
    tower = recovery.tower;
    updateFloors();
    nextFloor(now);
    return;
  }
  const source = [...recovery.stories];
  for (const entry of recovery.queue) {
    if (entry.round !== round || entry.floors !== source.length || !Array.isArray(entry.shape)) continue;
    combo = stackRules.advanceCombo(combo, stackRules.isFullWidth(source.at(-1), entry.shape));
    source.push(entry.shape);
  }
  tower = source.map(([left, right, artLeft = left]) => ({
    x: (left / 1000 - 0.5) * BASE_WIDTH,
    width: (right - left) / 1000 * BASE_WIDTH,
    artLeft: artLeft / 1000 * BASE_WIDTH,
  }));
  updateFloors();
  nextFloor(now);
}

function updateParty(next, seat, recovery) {
  const previous = partyRoom;
  partyRoom = next;
  const now = performance.now();
  if (!next) {
    round = 1;
    total = 0;
    prepareRound(now);
    if (nakaLaunch) setPhase('room', 'WAITING');
    else setPhase('ready', 'START', 'Line up the floor with the one below.');
    return;
  }
  if (next.phase === 'lobby') {
    if (previous?.phase !== 'lobby') {
      round = 1;
      total = 0;
      prepareRound(now);
    }
    setPhase('room', 'WAITING');
    return;
  }
  const player = next.players.find(member => member.seat === seat);
  if (!player) {
    party.leave();
    return;
  }
  const newRound = next.round !== previous?.round;
  if (next.phase === 'round') total = player.total;
  if (newRound && next.round > 0) {
    round = next.round;
    prepareRound(now);
    if (recovery && next.phase !== 'round') restoreTower(recovery, player, now);
  }
  if (next.phase === 'round' && (newRound || (next.naka && recovery))) {
    partyStart = now + (next.start - next.now);
    partyEnd = now + (next.end - next.now);
    if (partyStart > now) {
      setPhase('countdown', 'GET READY', 'The round starts together.');
    } else {
      deadline = partyEnd;
      sceneDirty = true;
      loadSite(SITES[round]);
      if (recovery) {
        restoreTower(recovery, player, recovery.tower ? now + recovery.nextAt - next.now : now);
        falling = null;
        summary.hidden = true;
      }
      updateClock(Math.max(0, Math.ceil((deadline - now) / 1000)));
      audio.start();
      const pendingFinish = recovery?.queue.some(entry => entry.round === round && entry.done);
      if (player.done || pendingFinish) {
        showPartyWait('Round complete!', tower.length - 1);
      } else if (recovery?.draft?.round === round && Number.isFinite(recovery.draft.x)) {
        falling = { ...motion, x: recovery.draft.x, started: now - DROP_MS };
        setPhase('dropping', 'DROP');
      } else {
        setPhase('moving', 'DROP');
      }
    }
    action.focus({ preventScroll: true });
  } else if (next.phase === 'between') {
    falling = null;
    updateFloors(player.floors, player.total);
    summaryTitle.textContent = 'Round complete!';
    summaryScore.textContent = roundScoreText(player.floors, player.bonus ?? 0);
    summaryTotal.textContent = `${player.total} total · Next round starts shortly`;
    summary.hidden = false;
    setPhase('party-wait', 'WAITING');
  } else if (next.phase === 'finished' && previous?.phase !== 'finished') {
    falling = null;
    updateFloors(player.floors, player.total);
    if (!player.left) recordBest(player.total);
    summaryTitle.textContent = 'Match complete!';
    resultYourScore.textContent = player.total;
    resultBest.textContent = best;
    const finished = next.players.filter(member => !member.left).sort((a, b) => b.total - a.total);
    const departed = next.players.filter(member => member.left).sort((a, b) => b.total - a.total);
    let rank = 1;
    resultRows.replaceChildren(...[...finished, ...departed].map((member, index) => {
      if (index && member.total !== finished[index - 1]?.total) rank = index + 1;
      const row = document.createElement('tr');
      const isYou = member.seat === seat;
      row.classList.toggle('is-you', isYou);
      row.classList.toggle('is-first', !member.left && rank === 1);
      const rankBadge = document.createElement('span');
      rankBadge.className = 'rank-badge';
      rankBadge.textContent = member.left ? '—' : rank;
      row.insertCell().append(rankBadge);

      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = member.name;
      if (isYou || member.left) {
        const status = document.createElement('span');
        status.className = 'result-status';
        status.textContent = member.left ? 'Left' : 'You';
        name.append(' ', status);
      }
      row.append(name);

      row.insertCell().textContent = member.total;
      return row;
    }));
    partyResults.hidden = false;
    summary.hidden = false;
    resultBack.textContent = next.naka ? 'Back to lobby' : 'Back to solo';
    setPhase('party-results', '');
    if (next.naka) nakaLaunch?.notify('ended');
    summary.focus({ preventScroll: true });
  }
}

const party = createTowerParty(updateParty, () => audio.prime(), lobbyArt);

function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  pixels = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixels);
  canvas.height = Math.round(height * pixels);
  particles.width = canvas.width;
  particles.height = canvas.height;
  sceneDirty = true;
}

function drawBackdrop(ground, scale) {
  const { image, sky } = activeSite;
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  if (!image.naturalWidth) return;

  const imageScale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * imageScale;
  const imageHeight = image.naturalHeight * imageScale;
  const top = ground - imageHeight * 0.855 + camera * scale * 0.6;
  context.drawImage(image, (width - imageWidth) / 2, top, imageWidth, imageHeight);
  if (top > 0) {
    const fade = context.createLinearGradient(0, top, 0, top + 100);
    fade.addColorStop(0, sky);
    fade.addColorStop(1, sky + '00');
    context.fillStyle = fade;
    context.fillRect(0, top - 1, width, 102);
  }
}

function drawStory(story, y, x = story.x, level = tower.length) {
  const sheet = towerStudio.facade(activeSite.id, level);
  const artScale = sheet.width / BASE_WIDTH;
  const sourceX = story.artLeft * artScale;
  const sourceWidth = Math.min(sheet.width - sourceX, story.width * artScale);
  context.drawImage(sheet, sourceX, 0, sourceWidth, sheet.height, x, y - FLOOR_HEIGHT - 2, story.width, FLOOR_HEIGHT + 3);
}

function drawFoundation(x, y, foundationWidth) {
  if (!lobbyArt.naturalWidth) return;
  const overhang = foundationWidth * 0.143;
  context.drawImage(lobbyArt, x - overhang, y - FLOOR_HEIGHT - 2, foundationWidth + overhang * 2, FLOOR_HEIGHT + 16);
}

function strokeLine(points, color, lineWidth, dash = []) {
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.setLineDash(dash);
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) context.lineTo(x, y);
  context.stroke();
  context.setLineDash([]);
}

function drawCrane(beamY, trolleyX, cargoY, cargoWidth, showCable) {
  const x = -275;
  const mastWidth = 27;
  const mastLength = -beamY;
  const beamStart = -329;
  const beamEnd = 315;
  const beamDepth = 17;

  context.fillStyle = '#aea8a0';
  context.fillRect(x - 18, -17, mastWidth + 36, 17);
  context.fillStyle = '#c6bfb1';
  context.fillRect(x - 13, -24, mastWidth + 26, 9);
  for (let y = -26; y > beamY; y -= 25) {
    const end = Math.max(beamY, y - 25);
    strokeLine([[x, y], [x + mastWidth, end], [x + mastWidth, y], [x, end]], '#e88e1e', 2.7);
  }
  strokeLine([[x, -24], [x, -mastLength - 13], [x + mastWidth, beamY - 50], [x + mastWidth, -24]], '#ffb426', 4);
  strokeLine([[x + mastWidth, beamY - 50], [beamEnd, beamY], [beamStart, beamY]], '#785b42', 1.1);
  context.fillStyle = '#ffb025';
  context.fillRect(beamStart, beamY - 2, beamEnd - beamStart, 4);
  context.fillRect(beamStart, beamY + beamDepth, beamEnd - beamStart, 4);
  for (let section = beamStart; section < beamEnd; section += 27) {
    strokeLine([[section, beamY + beamDepth], [Math.min(beamEnd, section + 13), beamY], [Math.min(beamEnd, section + 27), beamY + beamDepth]], '#ffbd30', 2.5);
  }
  context.fillStyle = '#b47b49';
  context.fillRect(beamStart - 4, beamY + 5, 26, 21);
  context.fillStyle = '#eb9e29';
  context.fillRect(x - 6, beamY + beamDepth + 2, mastWidth + 21, 31);
  context.fillStyle = '#29718c';
  context.fillRect(x - 1, beamY + beamDepth + 8, mastWidth + 11, 19);
  context.fillStyle = '#83c4dc';
  context.fillRect(x + 3, beamY + beamDepth + 11, 12, 10);

  if (showCable) {
    const hookY = cargoY - 19;
    const span = Math.min(65, cargoWidth * 0.34);
    strokeLine([[trolleyX, beamY + beamDepth], [trolleyX, hookY], [trolleyX - span, cargoY]], '#354c54', 1.8);
    strokeLine([[trolleyX, hookY], [trolleyX + span, cargoY]], '#354c54', 1.8);
    context.fillStyle = '#eaa71c';
    context.fillRect(trolleyX - 10, beamY + beamDepth - 1, 20, 9);
    context.fillRect(trolleyX - 5, hookY - 5, 10, 6);
  }
}

function drawGuide(top, next) {
  const cargoY = -next.y - DROP_DISTANCE;
  const roofY = -next.y;
  const center = top.x + top.width / 2;
  strokeLine([[center, cargoY + 4], [center, roofY - 3]], '#ffffffda', 2.4, [5, 7]);
  const travelCenter = next.center + next.width / 2;
  const laneY = cargoY - 14;
  strokeLine([[travelCenter - next.range, laneY], [travelCenter + next.range, laneY]], '#ffffffbb', 2.5, [6, 9]);
  for (const side of [-1, 1]) {
    const end = travelCenter + next.range * side;
    strokeLine([[end - 9 * side, laneY - 6], [end, laneY], [end - 9 * side, laneY + 6]], '#fff', 2.5);
  }
}

function drawPerfectEffect(effect, now) {
  const progress = (now - effect.started) / PERFECT_EFFECT_MS;
  const fade = 1 - progress;
  context.save();
  context.globalAlpha = fade;
  context.shadowColor = '#ffda59';
  context.shadowBlur = 14;
  context.strokeStyle = '#fff09e';
  context.lineWidth = 3;
  context.strokeRect(effect.x - 1, effect.y - 1, effect.width + 2, FLOOR_HEIGHT + 2);
  context.restore();
  if (reduceMotion.matches) return;

  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const spread = Math.floor(i / 2) / 6;
    const x = effect.x + (side === -1 ? 0 : effect.width) + side * (8 + progress * (28 + 38 * spread));
    const y = effect.y + FLOOR_HEIGHT / 2 + (spread - 0.5) * (18 + progress * 130) - progress * 27;
    const size = (3 + i % 4) * fade;
    context.save();
    context.globalAlpha = fade;
    strokeLine([[x - size, y], [x + size, y]], '#fff3b0', 2);
    strokeLine([[x, y - size], [x, y + size]], '#fff3b0', 2);
    context.restore();
  }
}

function drawImpact(now, ground, scale) {
  if (!impact) return;
  fx.setTransform(pixels, 0, 0, pixels, 0, 0);
  fx.clearRect(0, 0, width, height);
  const t = Math.min(1, (now - impact.started) / 760);
  if (t >= 1 || reduceMotion.matches) {
    impact = null;
    return;
  }
  const { x, y, width: span, streak: combo } = impact;
  fx.save();
  fx.translate(width / 2 + (x + span / 2) * scale, ground + (camera - y) * scale);
  fx.scale(scale, scale);
  fx.globalAlpha = 1 - t;
  if (combo) {
    const edge = -span / 2 + t * span;
    const sweep = fx.createLinearGradient(edge-42, 0, edge+42, 0);
    sweep.addColorStop(0, '#fff0');
    sweep.addColorStop(.5, '#fffc');
    sweep.addColorStop(1, '#fff0');
    fx.fillStyle = sweep;
    fx.fillRect(-span/2, -FLOOR_HEIGHT, span, FLOOR_HEIGHT);
    fx.fillStyle = '#fffbc0';
    fx.shadowColor = '#ffb319';
    fx.shadowBlur = 14;
    fx.fillRect(-span / 2, -4, span, 7);
    if (combo >= 3) {
      fx.strokeStyle = combo >= 5 ? '#66fff3' : '#fff284';
      fx.lineWidth = 4 * (1-t);
      fx.beginPath();
      fx.ellipse(0, 0, span / 2 + t*105, t*44 + 8, 0, 0, Math.PI*2);
      fx.stroke();
    }
    fx.shadowBlur = 0;
  }
  for (let i=0; i<(combo>=5?42:20); i++) {
    const side = i%2 ? 1 : -1;
    const u = (i * .618) % 1;
    fx.save();
    fx.translate(side * (span/2 + t*(18+u*84)), -t*(30+u*94)+t*t*96);
    fx.rotate(t*6+i);
    if (combo || (side===impact.cut && i%3===0)) {
      fx.fillStyle = combo ? ['#fffba8','#ffc03b','#ffffff','#5affed'][i%4] : '#8fbbcb';
      fx.fillRect(-3,-5,6,10);
    } else {
      fx.globalAlpha *= .42;
      fx.fillStyle = '#fff3d6';
      fx.beginPath(); fx.arc(0,0,4+t*17,0,Math.PI*2); fx.fill();
    }
    fx.restore();
  }
  if (combo >= 5) {
    const pulse = fx.createLinearGradient(0, 0, 0, 245);
    pulse.addColorStop(0, '#5bffdf77');
    pulse.addColorStop(1, '#50fff000');
    fx.fillStyle = pulse;
    fx.fillRect(-span / 2, 0, span, Math.min(245, y));
  }
  if (combo >= 10) {
    for (const side of [-1,1]) {
      fx.strokeStyle = side>0 ? '#ffd05a' : '#ff8eb7';
      fx.lineWidth=4;
      for(let i=0;i<20;i++) {
        const a=i*Math.PI/10;
        const cx=side*width*.32/scale;
        fx.beginPath();
        fx.moveTo(cx+Math.cos(a)*t*86,-132+Math.sin(a)*t*86);
        fx.lineTo(cx+Math.cos(a)*t*112,-132+Math.sin(a)*t*112);
        fx.stroke();
      }
    }
  }
  fx.restore();
}

function render(now) {
  const reduced = reduceMotion.matches;
  const dt = Math.min(80, now - lastFrame);
  lastFrame = now;
  const pullback = reveal && !reduced ? Math.min(1, Math.max(0, (now - reveal.started - 200) / 780)) : 0;
  const zoom = 1 - (1 - (1 - pullback) ** 3) * (1 - Math.min(0.88, 510 / (tower.length * FLOOR_HEIGHT + 120)));
  const scale = Math.min(height / 810, width / 650) * zoom;
  const ground = height * 0.855;
  const rivalInset = partyRoom && gameSurface.clientWidth <= 760 && height > 590 ? 195 : 0;
  const peak = Math.max(510, tower.length * FLOOR_HEIGHT + DROP_DISTANCE + FLOOR_HEIGHT + 135);
  const lift = Math.max(0, peak - (ground - Math.max(height * 0.14, rivalInset - 72 * scale)) / scale);
  const ambient = !reduced && !document.hidden && (phase === 'ready' || phase === 'moving' || phase === 'dropping');
  const refresh = ambient && now - skyFrame > 40;
  const animating = phase === 'moving' || falling || scraps.length || perfectEffect || impact || refresh || (reveal && pullback < 1 && !reduced);
  audio.environment(activeSite.id, phase === 'moving', tower.length - 1, motion.elapsed / motion.duration);
  if (!sceneDirty && camera === lift && !animating) return;
  camera = reduceMotion.matches || Math.abs(lift - camera) < 0.05 ? lift : camera + (lift - camera) * (1 - Math.exp(-dt / 95));
  if (refresh || !renderer3d || sceneDirty || backdropSite !== activeSite || backdropCamera !== camera) {
    context.setTransform(pixels, 0, 0, pixels, 0, 0);
    drawBackdrop(ground, scale);
    skyFrame = now;
    towerStudio.skyline(context, width, height, ground, scale, camera, activeSite.id, reduced ? 0 : now, tower.length - 1);
    backdropSite = activeSite;
    backdropCamera = camera;
  }
  sceneDirty = false;

  const cargo = falling ?? motion;
  const progress = falling ? Math.min(1, (now - falling.started) / DROP_MS) : 0;
  const activeCargo = ['ready', 'moving', 'dropping', 'drop-request', 'countdown'].includes(phase);
  const debrisMs = reveal?.missed && !reduced ? 1250 : 760;
  scraps = scraps.filter((piece) => now - piece.started < debrisMs);
  const age = impact ? (now - impact.started) / 1000 : 1;
  const squash = reduced || age >= .22 ? 1 : 1 - .125 * Math.sin(age / .22 * Math.PI * 2) * (1 - age/.22);
  drawImpact(now, ground, scale);
  if (renderer3d) {
    renderer3d.render({
      width, height, scale, squash, debrisMs, lift: camera, baseline: ground, site: activeSite.id,
      stories: tower, moving: cargo, fallingProgress: progress, activeCargo,
      showGuide: activeCargo && !falling, scraps, effect: perfectEffect,
      reduced: reduceMotion.matches, now,
    });
    return;
  }

  context.save();
  context.translate(width / 2, ground + camera * scale);
  context.scale(scale, scale);
  const cargoBottom = -cargo.y - DROP_DISTANCE;
  const top = tower.at(-1);
  const craneY = Math.min(-455, cargoBottom - FLOOR_HEIGHT - 80);

  drawCrane(craneY, cargo.x + cargo.width / 2, cargoBottom - FLOOR_HEIGHT, cargo.width, activeCargo && !falling);
  drawFoundation(tower[0].x, 0, tower[0].width);
  tower.slice(1).forEach((story, index) => {
    context.save();
    context.translate(0, -(index + 1) * FLOOR_HEIGHT);
    if (index === tower.length - 2) context.scale(1, squash);
    drawStory(story, 0, story.x, index + 1);
    context.restore();
  });
  if (perfectEffect) drawPerfectEffect(perfectEffect, now);
  if (activeCargo) {
    if (!falling) drawGuide(top, cargo);
    drawStory(cargo, cargoBottom + DROP_DISTANCE * progress ** 2);
  }
  for (const piece of scraps) {
    const t = (now - piece.started) / debrisMs;
    const y = -piece.y + 570 * t ** 2;
    context.save();
    context.globalAlpha = 1 - t;
    context.translate(piece.x + piece.width / 2 + piece.direction * 85 * t, y);
    if (!reduceMotion.matches) context.rotate(piece.direction * t);
    drawStory(piece, 0, -piece.width / 2, piece.y / FLOOR_HEIGHT);
    context.restore();
  }
  context.restore();
}

async function enable3d() {
  if (location.protocol === 'file:') return;
  try {
    const { createTowerScene } = await import('./scene3d.js');
    renderer3d = createTowerScene(canvas3d, {
      facade: towerStudio.facade, lobbyArt, floorHeight: FLOOR_HEIGHT, baseWidth: BASE_WIDTH,
      dropDistance: DROP_DISTANCE, effectMs: PERFECT_EFFECT_MS,
    });
    sceneDirty = true;
    canvas3d.hidden = false;
    gameSurface.dataset.renderer = '3d';
  } catch {
    // The Canvas 2D renderer can run without WebGL or the Three.js module.
  }
}

function frame(now) {
  if (phase === 'countdown') {
    if (now >= partyStart) startRound(partyStart, partyEnd);
    else {
      const label = `STARTS IN ${Math.ceil((partyStart - now) / 1000)}`;
      if (action.textContent !== label) action.textContent = label;
    }
  }
  if (['moving', 'dropping', 'drop-request'].includes(phase)) {
    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    updateClock(seconds);
    if (phase === 'dropping' && falling && now - falling.started >= DROP_MS) {
      settleFloor(now);
    } else if (phase === 'moving' && !seconds) {
      endRound('Time’s up!');
    } else if (phase === 'moving') {
      motion.elapsed = Math.max(0, Math.floor(now - motion.started));
      motion.x = stackRules.positionAt(motion, motion.elapsed);
    }
  }
  if (perfectEffect && now - perfectEffect.started >= PERFECT_EFFECT_MS) {
    perfectEffect = null;
    sceneDirty = true;
    feedback.textContent = '';
  }
  if (width && height) render(now);
  requestAnimationFrame(frame);
}

action.addEventListener('click', pressAction);
resultBack.addEventListener('click', () => {
  if (nakaLaunch) {
    resultExitStatus.textContent = 'Opening NAKA Lite results… If this screen stays open, select See results in the NAKA Lite sidebar.';
  }
  party.leave();
});
document.addEventListener('keydown', (event) => {
  if (!resultExit.hidden) return;
  if (event.code !== 'Space' && event.key !== 'Enter') return;
  if (event.target !== action && event.target.closest?.('button, input, dialog')) return;
  if (document.querySelector('#party-dialog').open) return;
  event.preventDefault();
  if (!event.repeat) pressAction();
});
new ResizeObserver(resize).observe(canvas);
canvas3d.addEventListener('webglcontextlost', () => {
  renderer3d = null;
  sceneDirty = true;
  canvas3d.hidden = true;
  gameSurface.dataset.renderer = '2d';
});

bestLabel.textContent = `PERSONAL BEST ${best}`;
prepareRound(performance.now());
resize();
const rendererReady = enable3d();
requestAnimationFrame(frame);
if (nakaLaunch) {
  setPhase('room', 'WAITING');
  const waitForArt = Promise.allSettled([activeSite.image, lobbyArt]
    .map(image => image.decode?.()));
  void Promise.race([Promise.all([rendererReady, waitForArt]), new Promise(resolve => setTimeout(resolve, 5000))])
    .then(() => {
      party.restore();
      requestAnimationFrame(() => requestAnimationFrame(() => nakaLaunch.notify('ready')));
    });
} else {
  party.restore();
}
