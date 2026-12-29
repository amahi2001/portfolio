// The contact log: a slot per animal in the console, and a named row beside the email button.
// Icons are 12 × 9 art pixels. Each letter picks a color.
import { $ } from './util.ts';

const INK: Record<string, string> = {
  g: '#1f7a55', G: '#8fae3c', c: '#efe2a0', b: '#2c55a8', B: '#5f8fdc', w: '#dbe8f4', r: '#bd3555', s: '#75cedb',
  p: '#6b2478', P: '#a03ab0', y: '#f8d860', o: '#8a3350', O: '#c25a5c', k: '#081932', R: '#ff724e', h: '#df853b', e: '#57f2fb',
};
const ICONS = {
  Turtle: '............|....ggggg...|..ggGGgGGg..|cc.gGGgGGgg.|ckcggggggggc|.cccccccccc.|..cg....cg..|.cg......cg.|............',
  Whale: '.........b.b|.........bbb|...bbbb...b.|..bbBBBbb.b.|.bbbbBBBbbb.|bkbbbbbbbb..|wwwwwbbbb...|.wwwbb......|....bb......',
  Oarfish: '........r.r.|........rrr.|.........sss|.rrr....ssks|rsssr...ssss|ss.ssr.rss..|s...ssrss...|.....sss....|............',
  Angler: '......PPP...|.....P...yy.|.P..pPp..yy.|.PpppPpypp..|..PppPppy.y.|.PpppPpp....|.P.ppppppyp.|....pPpppp..|............',
  Octopus: '....ooo.....|oo.oOOOo.oo.|oOooOOOooOo.|.oooOOoooo..|..okoOoko...|..ooooooo...|.oOoOoOoOo..|.o.o.o.o.o..|o..o...o..o.',
  Crab: '............|RR.......RR.|R..hhhhh..R.|RR.hkkkh.RR.|.RRkekekRR..|..RhkkkhR...|.RRRRRRRRR..|R.R.R.R.R.R.|............',
};

function icon(name: Animal) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 12, height: 9 }), g = canvas.getContext('2d')!;
  ICONS[name].split('|').forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '.') { g.fillStyle = INK[c]; g.fillRect(x, y, 1, 1); }
  }));
  return canvas;
}

/** Everything the sonar can meet. */
export type Animal = keyof typeof ICONS;

export function contactLog(names: Animal[]) {
  const row = $('.contact-log'), line = document.createElement('p'), met = new Set<Animal>();
  const slots = [$('.slots'), row].flatMap((home, named) => names.map(name => {
    const slot = document.createElement('i'), label = document.createElement('span');
    label.textContent = named ? '???' : '?';
    slot.className = 'slot';
    slot.append(icon(name), label);
    home.append(slot);
    return { name, slot, label, named };
  }));
  const says = document.createElement('span');
  line.append(icon('Crab'), says);
  row.append(line);
  row.hidden = false;
  const count = () => {
    const all = met.size === names.length;
    row.classList.toggle('all', all);
    says.textContent = `${met.size} of ${names.length} met. ` + (all ? 'The crab is impressed.' : 'Someone is still hiding.');
  };
  count();
  return (name: Animal) => {
    met.add(name);
    for (const s of slots) if (s.name === name) {
      s.slot.classList.add('met');
      s.label.textContent = s.named ? name : '';
    }
    count();
  };
}
