// Pure simulation. Durations are active seconds, excluding pauses.
export const modes = { rush: '60 秒冲刺', endless: '无尽巡航', daily: '今日航线' };
export const drills = { mixed: '由易到难', keys: '单字母', words: '单词' };
export const hull = 6;
export const leg = 8;
export const dailyGoal = 24;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const vocabulary = [
  'air ant arc art ash bay bee bin bud bus can cap car cat cod cup day den dew dig dog dot dry dye ear eat egg elk end eye fan fin fir fix fly fog fox fun fur gap gem get gum hat hen hop hot hut ice ink ivy jam jar jet joy key kit lab lap let lid lip log low map mix mud net new nod nut oak oar oil old one owl pad pen pie pin pod pop pot ray red rib rim run rug sea see set sky sun tea ten tie tip toe top toy try two use van vet war wax web wet win yak yes zip zoo',
  'aqua arch atom away bake ball barn bear bell bird blue boat bold book born cafe calm camp card cave chip city clay coal coat cool coral crab crew dart dawn deck deep dive dock door drop drum dune dusk east echo edge face farm fast fern fish flag flap foam frog fuel game gate glow gold grey gull hand heat hill home idea iris isle jump keen kite lake land leaf left lift line link lion lock look loop luck mail main mast mint moon moss move nest next nose note open pace palm park path peak pine pink play pond pool port rain reef ride ring rise rock roll roof room sail sand seal ship show slow snow soar soft song spin star step surf swim tail team tide time tiny tree trip tuna turn warm wave west wild wind wing wood yard zero zone',
  'above acorn alert amber angel apple arrow beach berry black blade bloom board boost brave bread brick brook cabin cable canoe cargo catch chase climb clock cloud coast comet coral crane curve dance depth dream drift eagle earth enjoy enter field flame fleet float flock floor forest frame fresh front frost glass globe glove grace grape grass green guide happy heart honey horse hotel house hover human input jelly light magic mango maples march match metal motor mount mouse music night north ocean olive orbit paint panda paper patch pearl phase piano pilot plane plant point press pride pulse radar radio river robot route sandy scale scope shark shell shine shore skill smile smoke solar solid sound south space speed spray start stone storm sugar sunny swift table tiger torch touch tower track train trail travel trees trust under unity video voice water whale wheel white world write young zebra',
  'airway animal anchor arcade autumn beacon breeze bridge button camera canyon castle cherry circle coffee corner cruise desert dragon energy engine escape flight flower forest friend garden gentle golden ground harbor helmet hidden island jungle launch letter little magnet mangoes marine meadow memory mirror motion nature orange oxygen parade pepper planet player pocket purple racing rocket safety sailor school screen shield signal silver simple smooth spring stream summit sunset target ticket tomato travel turtle valley vector violet vision voyage window yellow',
  'aircraft airport balloon captain channel circuit coconut compass control crystal current dolphin evening feather freedom gateway horizon journey lantern morning rainbow sunshine thunder weather captain imagine kingdom landscape passage penguin pyramid rainbow station sunrise whisper'
].map((line, i) => [...new Set(line.toUpperCase().split(' ').filter(w => w.length >= i + 3 && w.length <= (i === 4 ? 9 : i + 3)))]);

export function randomFrom(seed) {
  let n = 2166136261;
  for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return () => {
    n = Math.imul(n ^ (n >>> 15), 1 | n) + 0x6d2b79f5 | 0;
    let v = Math.imul(n ^ (n >>> 7), n | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function localDay(date = new Date()) {
  const pad = v => String(v).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function letterFor(event) {
  if (event.metaKey || event.altKey || event.ctrlKey || event.repeat || event.isComposing) return '';
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  return event.key === 'Unidentified' && /^Key[A-Z]$/.test(event.code) ? event.code[3] : '';
}

export class Run {
  constructor(mode = 'rush', drill = 'mixed', day = localDay(), seed = Math.random()) {
    this.mode = mode;
    this.drill = mode === 'daily' ? 'mixed' : drill;
    this.day = day;
    this.random = randomFrom(mode === 'daily' ? 'air-' + day : seed);
    this.phase = 'ready';
    this.lives = hull;
    this.elapsed = this.score = this.correct = this.errors = this.takedowns = 0;
    this.combo = this.peak = this.burst = this.shields = this.serial = 0;
    this.recent = [];
    this.lock = -1;
    this.targets = [null, null, null];
    this.deal();
  }

  get accuracy() {
    const total = this.errors + this.correct;
    return total ? Math.round(100 * this.correct / total) : 100;
  }
  get wpm() { return Math.min(999, Math.round(this.correct * 12 / Math.max(this.elapsed, 1))); }
  get level() { return 1 + Math.floor(this.takedowns / leg); }
  get time() { return this.mode === 'rush' ? Math.max(0, 60 - this.elapsed) : this.elapsed; }
  get progress() {
    if (this.mode === 'rush') return this.time / 60;
    if (this.mode === 'daily') return this.takedowns / dailyGoal;
    return this.takedowns % leg / leg;
  }
  get recordKey() { return this.mode === 'daily' ? 'daily-' + this.day : this.mode + '-' + this.drill; }

  choose(tier) {
    const family = tier < 0 ? [...alphabet] : vocabulary[Math.min(tier, vocabulary.length - 1)];
    const initials = this.targets.filter(Boolean).map(t => t.text[0]);
    const pool = family.filter(word => !initials.includes(word[0]));
    let candidates = pool.filter(word => !this.recent.includes(word));
    if (!candidates.length) candidates = pool;
    const word = candidates[Math.floor(this.random() * candidates.length)];
    this.recent.push(word);
    if (this.recent.length > 16) this.recent.shift();
    return { text: word, index: 0, id: ++this.serial };
  }

  deal() {
    // A daily wave is generated as a unit so typing order never changes the route.
    if (this.mode === 'daily' && this.targets.some(Boolean)) return;
    this.targets.forEach((target, lane) => {
      if (target) return;
      const tier = this.mode === 'daily' ? Math.floor(this.takedowns / 6) - 1 :
        this.drill === 'keys' ? -1 : this.level - (this.drill === 'mixed' ? 2 : 1);
      this.targets[lane] = this.choose(tier);
    });
  }

  start(now) {
    if (this.phase !== 'ready' && this.phase !== 'paused') return;
    this.phase = 'flying';
    this.mark = now;
  }

  advance(now) {
    if (this.phase !== 'flying') return;
    const delta = Math.max(0, now - this.mark);
    this.mark = now;
    this.elapsed += delta;
    this.burst = Math.max(0, this.burst - delta);
    if (this.mode === 'rush' && this.elapsed >= 60) {
      this.elapsed = 60;
      this.finish('time');
    }
  }

  pause(now) {
    this.advance(now);
    if (this.phase === 'flying') this.phase = 'paused';
  }

  finish(reason) {
    this.phase = 'over';
    this.reason = reason;
    if (reason === 'complete') this.score += Math.max(0, 3000 - Math.floor(this.elapsed * 20));
  }

  input(key, now) {
    this.advance(now);
    if (this.phase !== 'flying' || !/^[A-Z]$/.test(key)) return null;
    const lane = this.lock === -1 ? this.targets.findIndex(t => t && t.text[0] === key) : this.lock;
    const target = this.targets[lane];
    if (!target || target.text[target.index] !== key) {
      this.errors++;
      this.combo = this.burst = 0;
      const blocked = this.shields > 0;
      if (blocked) this.shields--;
      else this.lives--;
      if (this.lives === 0) this.finish('damage');
      return { miss: true, blocked, lane: this.lock };
    }

    this.correct++;
    target.index++;
    this.lock = lane;
    const kill = target.index === target.text.length;
    const points = (10 + (kill ? 40 + 5 * Math.min(this.combo, 12) : 0)) * (this.burst ? 2 : 1);
    this.score += points;
    let power = false;
    if (kill) {
      this.takedowns++;
      this.combo++;
      this.peak = Math.max(this.peak, this.combo);
      this.lock = -1;
      this.targets[lane] = null;
      if (this.combo % 5 === 0) {
        this.burst = 5;
        this.shields = 1;
        power = true;
      }
      if (this.mode === 'daily' && this.takedowns === dailyGoal) this.finish('complete');
      else this.deal();
    }
    return { lane, kill, points, power, word: target.text, index: target.index };
  }
}
