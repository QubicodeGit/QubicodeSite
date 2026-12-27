(() => {
  'use strict';
  const $ = (query, root = document) => root.querySelector(query);
  const all = (query, root = document) => Array.from(root.querySelectorAll(query));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const nav = $('nav');
  const menu = $('.toggle');
  function setMenu(open) {
    menu.setAttribute('aria-expanded', open);
    nav.classList.toggle('open', open);
  }
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  document.addEventListener('click', e => { if (!menu.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin', e => { if (!e.target.closest('header')) setMenu(false); });
  matchMedia('(max-width: 820px)').addEventListener('change', () => setMenu(false));
  const current = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const link = $('nav a[href="#' + entry.target.id + '"]');
      if (entry.isIntersecting) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }, {rootMargin: '-22% 0px -65% 0px'});
  all('nav a').forEach(link => current.observe($(link.hash)));

  // Lean the lettering a little on desktop. The painted shot stays still.
  const hero = $('.hero');
  const logo = $('h1', hero);
  const tilt = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  function resetTilt() {
    logo.style.removeProperty('--lean-x');
    logo.style.removeProperty('--lean-y');
  }
  hero.addEventListener('pointermove', e => {
    if (!tilt.matches || e.pointerType !== 'mouse') return;
    const rect = hero.getBoundingClientRect();
    logo.style.setProperty('--lean-x', (4 - (e.clientY-rect.top) / rect.height * 8).toFixed(1) + 'deg');
    logo.style.setProperty('--lean-y', ((e.clientX-rect.left) / rect.width * 12 - 6).toFixed(1) + 'deg');
  });
  hero.addEventListener('pointerleave', resetTilt);
  tilt.addEventListener('change', resetTilt);

  const trailer = $('#trailer');
  const player = $('video', trailer);
  const clip = $('#gameplay-video video');
  const lane = $('.lane');
  const visible = new Set();

  // The short silent preview plays only in view. Load the full clip on request.
  function refreshMotion() {
    const active = !document.hidden && !trailer.open;
    if (active && visible.has(clip) && !reduced.matches && !navigator.connection?.saveData) {
      if (!clip.hasAttribute('src')) clip.src = clip.dataset.preview;
      clip.muted = true;
      clip.play().catch(() => { /* Keep the poster on browsers that block autoplay. */ });
    } else clip.pause();
    cancelAnimationFrame(request);
    pressUntil = 0;
    if (active && visible.has(lane)) {
      previousTime = 0;
      request = requestAnimationFrame(draw);
    }
  }
  all('[data-watch]').forEach(btn => btn.addEventListener('click', () => {
    trailer.showModal();
    refreshMotion();
    if (player.ended) player.currentTime = 0;
    player.play().catch(() => { /* Native controls are also available. */ });
  }));
  function dismiss() {
    if (trailer.classList.contains('closing')) return;
    player.pause();
    if (reduced.matches) return trailer.close();
    trailer.classList.add('closing');
    const exit = trailer.animate([{opacity:1}, {opacity:0, scale:.88, translate:'0 18px'}],
      {duration:170, easing:'ease-in', fill:'forwards'});
    exit.onfinish = () => {
      trailer.close();
      trailer.classList.remove('closing');
      exit.cancel();
    };
  }
  $('.exit', trailer).addEventListener('click', dismiss);
  trailer.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  trailer.addEventListener('close', () => {
    player.pause();
    refreshMotion();
  });
  trailer.addEventListener('click', e => {
    if (e.target === trailer) dismiss();
  });

  // Match the drawn circles and gun pivot in the booth's 560 x 448 viewBox.
  const aim = $('.aim');
  const guide = $('#dot-line');
  const bull = $('.bull');
  const plate = $('.plate');
  const face = $('.face');
  const stage = $('.midnight');
  const marker = $('.impact');
  const stars = all('.stars i');
  const effects = $('.fx');
  const originX = 280, originY = 307, targetY = 128, radius = 50;
  const height = originY - targetY;
  const radians = Math.PI / 180;
  let request, previousTime = 0, streak = 0, best = 0;
  let sweep = -1.32, angle = -42, targetX = originX;
  let shot = null, pressUntil = 0, anchorX = originX, travel = 0;
  let feedback;
  const clamp = t => Math.max(0, Math.min(1, t));
  const ease = t => t*t*(3-2*t);
  const targetArt = () => streak % 3 === 2 ? '#star-target' : '#regular-target';

  function svgNode(parent, tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }
  function bulb(parent, x, y, radius, index) {
    const lamp = svgNode(parent, 'circle', {cx:x, cy:y, r:radius});
    lamp.style.setProperty('--offset', -index * .21 + 's');
  }
  const cord = $('.garland');
  for (let i=0; i<32; i++) {
    const t = (i%8+.5)/8;
    bulb(cord, -20 + 360*(Math.floor(i/8)+t), 8+182*t*(1-t), 7, i);
  }
  for (let i=0; i<8; i++) {
    for (const x of [22.5, 537.5]) bulb($('.bulbs'), x, 78.5+i*37.55, 6, i);
  }

  // Break the current artwork along six shared jagged seams. Reuse these
  // clips on every hit so the flying pieces keep the exact face and paint.
  const debris = $('.debris');
  const defs = $('defs', lane);
  const seams = [
    ['-4,-28','2,-24','-9,-72'], ['19,-17','20,-10','63,-39'],
    ['21,9','24,4','69,30'], ['6,22','12,19','14,71'],
    ['-19,18','-12,20','-54,50'], ['-24,-5','-22,-11','-71,-20']
  ];
  const pieces = seams.map((edge, i) => {
    const next = seams[(i+1)%seams.length];
    const id = 'split-' + i;
    const clip = svgNode(defs, 'clipPath', {id});
    svgNode(clip, 'path', {d:'M0 0L' + edge.concat([...next].reverse()).join(' ') + 'Z'});
    const chip = svgNode(debris, 'g', {});
    const mask = 'url(#' + id + ')';
    const rim = svgNode(chip, 'g', {transform:'translate(0 4)'});
    svgNode(rim, 'circle', {r:51, fill:'#86310b', 'clip-path':mask});
    const surface = svgNode(chip, 'use', {'clip-path':mask});
    const direction = (i-1)*Math.PI/3 - .15;
    const dx = Math.cos(direction), dy = Math.sin(direction);
    // Each wedge spins around its own centre rather than the old hub.
    chip.style.transformOrigin = (dx*30)+'px '+(dy*30)+'px';
    return {chip, surface, dx, dy, spin:i%2 ? 1 : -1};
  });
  function scatter(art, x, full) {
    for (const {chip,surface,dx,dy,spin} of pieces) {
      surface.setAttribute('href',art);
      const vx = dx * (230 + Math.random()*65) * (full ? 1.2 : 1);
      const vy = dy * 160 - 18 - Math.random()*18;
      const spinRate = (270 + Math.random()*200) * spin;
      const duration = full ? 620 : 500;
      // Sample the parabola once per shot; the browser interpolates between poses.
      const frames = Array.from({length:11}, (_,i) => {
        const t = duration*i/10000;
        const px = x + vx*t, py = targetY + vy*t + 735*t*t;
        return {
          transform:'translate('+px+'px,'+py+'px) rotate('+spinRate*t+'deg) scale('+(1-.46*i/10)+')',
          opacity:clamp((10-i)/3)
        };
      });
      chip.animate(frames, duration);
    }
  }

  function awardStar(index, full) {
    const star = stars[index];
    const land = () => {
      star.classList.add('lit');
      if (!reduced.matches) {
        const recipients = full ? stars : [star];
        recipients.forEach((s,i) => s.animate([
          {scale:1}, {scale:1.55,rotate:'-14deg',offset:.38}, {scale:1}
        ], {duration:270,delay:i*40}));
      }
    };
    if (reduced.matches) return land();
    const rect = lane.getBoundingClientRect();
    const goal = star.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    const x = rect.left + rect.width * targetX / 560;
    const y = rect.top + rect.height * targetY / 448;
    const dx = goal.left + goal.width/2 - x, dy = goal.top + goal.height/2 - y;
    const prize = svgNode(stage,'svg',{class:'reward', 'aria-hidden':'true',viewBox:'0 0 64 64'});
    svgNode(prize,'use',{href:'#prize',width:64,height:64});
    prize.style.left = x - bounds.left + 'px';
    prize.style.top = y - bounds.top - stage.clientTop + 'px';
    const frames = Array.from({length:13}, (_,i) => {
      const t = i/12;
      const arc = 4*t*(1-t);
      return {
        transform:'translate('+(dx*t+arc*28)+'px,'+(dy*t-arc*74)+'px) rotate('+(t*360)+'deg) scale('+(1-.58*t+.35*arc)+')',
        opacity:clamp(t*9)
      };
    });
    const flight = prize.animate(frames,{duration:full ? 480 : 390,easing:'ease-in-out'});
    flight.onfinish = () => { prize.remove(); land(); };
  }

  function effect(tag, attrs, frames, duration) {
    const el = svgNode(effects, tag, attrs);
    const animation = el.animate(frames, {duration,fill:'both',easing:'ease-out'});
    animation.onfinish = () => el.remove();
  }
  function confetti(x,y,full) {
    const count = full ? 26 : 9;
    for (let i=0; i<count; i++) {
      const arc = i * Math.PI * 2 / count;
      const vx = Math.cos(arc) * (60+Math.random()*65) * (full ? 1.9 : 1);
      const vy = Math.sin(arc) * (full ? 130 : 84);
      const color = ['#fff8df','#ffdc2a','#ff4844','#64ffec'][i%4];
      effect('rect', {x,y,width:9,height:i%2?14:7,rx:2,fill:color}, [
        {opacity:0,translate:'0px 0px',rotate:'0deg'},
        {opacity:1,translate:vx*.58+'px '+(vy-18)+'px',rotate:'135deg',offset:.36},
        {opacity:0,translate:vx+'px '+(vy+(full?265:85))+'px',rotate:'310deg'}
      ], (full?740:405)+Math.random()*190);
    }
  }
  // Paint and score from the same pose. The perpendicular gap is the
  // distance from the centre of the bullseye to the line of fire.
  function gap() {
    return Math.abs((targetX-originX)*Math.cos(angle*radians) - height*Math.sin(angle*radians));
  }
  function positionTarget(x) {
    if (targetX === x) return;
    targetX = x;
    bull.setAttribute('transform','translate('+x+' '+targetY+')');
  }
  function paintAim() {
    aim.setAttribute('transform','translate('+originX+' '+originY+') rotate('+angle+')');
    const error = gap();
    const linedUp = error <= radius;
    lane.classList.toggle('on-target',linedUp);
    // End the dotted guide at the near edge of the disc.
    const distance = linedUp ? (targetX-originX)*Math.sin(angle*radians) +
      height*Math.cos(angle*radians) - Math.sqrt(radius*radius-error*error) - 6 :
      (originY-71)/Math.cos(angle*radians);
    guide.setAttribute('d','M0-95V-' + Math.round(distance));
  }

  function showResult({hit, full, error}) {
    const count = streak ? (streak-1)%3+1 : 0;
    const record = streak > best;
    best = Math.max(best,streak);
    $('#best').textContent = best;
    $('#streak').textContent = streak;
    stars.forEach((star,i) => star.classList.toggle('lit', i < count-1));
    if (hit) {
      awardStar(count-1, full);
      if (!reduced.matches) {
        const numbers = record ? [$('#best'), $('#streak')] : [$('#streak')];
        numbers.forEach(n => n.animate([{scale:1},{scale:1.55},{scale:1}],280));
      }
    }
    const message = full ? (streak===3 ? 'Three in a row!' : streak+' in a row!') :
      error <= 12 ? 'Bullseye!' : hit ? (count===2 ? 'One more!' : 'Pop!') :
      error<70 ? 'So close!' : 'Try again!';
    marker.classList.toggle('miss', !hit);
    marker.textContent = message;
    $('#shot-status').textContent = message + ' Streak ' + streak + '. Best ' + best + '.' +
      (count===2 ? ' Gold target up next.' : '');
    const duration = full ? 770 : hit ? 540 : 380;
    marker.getAnimations().forEach(animation => animation.cancel());
    if (!reduced.matches) marker.animate([
      {opacity:0,scale:.4},{opacity:1,scale:1.12,offset:.21},{opacity:1,scale:1,offset:.42},
      {opacity:1,scale:1,offset:.76},{opacity:0,scale:.94,transform:'translateY(-13px)'}
    ],{duration,fill:'both'});
    clearTimeout(feedback);
    feedback = setTimeout(() => { marker.textContent = ''; }, duration);
  }

  function impact(s) {
    if (s.hit) {
      if (!reduced.matches) {
        scatter(targetArt(), targetX, s.full);
        confetti(s.x,s.y,s.full);
        effect('circle',{cx:s.x,cy:s.y,r:47,fill:'none',stroke:'#fff8b6','stroke-width':6},
          [{scale:.4,opacity:1},{scale:1.75,opacity:0}],285);
      }
      stage.classList.toggle('jackpot',s.full);
      const side = targetX === originX ? (Math.random()>.5 ? 1 : -1) : Math.sign(originX-targetX);
      anchorX = originX + side*(70+Math.random()*68);
      // Resume at the same angle, sweeping toward the new target.
      const phase = Math.asin(angle/44);
      sweep = side > 0 ? phase : Math.PI - phase;
      travel = 0;
    } else {
      anchorX = targetX;
      if (streak%3 === 2 && !reduced.matches) {
        face.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],165);
      }
      if (!reduced.matches) effect('circle',{cx:s.x,cy:s.y,r:16,fill:'#fff8e4'},
        [{scale:.3,opacity:1},{scale:2.2,opacity:0}],250);
    }
    streak = s.hit ? streak+1 : 0;
    face.setAttribute('href',targetArt());
    showResult(s);
  }

  function advanceShot(delta) {
    const s = shot;
    s.elapsed += delta;
    const age = s.elapsed - s.flight;
    if (age < 0) return;
    if (!s.landed) {
      s.landed = true;
      impact(s);
    }
    const t = clamp(age / s.recovery);
    if (s.hit && !reduced.matches) {
      // Stow the bare post, slide the carriage, then flick the new face up.
      positionTarget(s.start + (anchorX-s.start)*ease(clamp((t-.05)/.64)));
      const rise = clamp((t-.45)/.55);
      const spring = 1 + 2.65*(rise-1)**3 + 1.65*(rise-1)**2;
      const scale = 1-ease(clamp(t/.22)) + spring;
      plate.style.transform = 'scaleY('+scale+')';
      face.style.opacity = rise ? 1 : 0;
    }
    if (t < 1) return;
    positionTarget(anchorX);
    plate.style.removeProperty('transform');
    face.style.removeProperty('opacity');
    lane.classList.remove('recovering');
    stage.classList.remove('jackpot');
    shot = null;
    paintAim();
  }

  function draw(time) {
    const delta = previousTime ? Math.min((time-previousTime)/1000, .05) : 0;
    previousTime = time;
    if (shot) advanceShot(delta);
    else if (time >= pressUntil) {
      // Unlock a gentle rail movement after the first three hits. Even at
      // maximum travel, the entire disc stays on screen and within the sweep.
      if (streak >= 3 && !reduced.matches) {
        travel += delta * 1.95;
        positionTarget(anchorX + Math.sin(travel)*Math.min(24,10+streak*2));
      }
      sweep += delta * (reduced.matches ? .92 : 1.52 + Math.min(streak, 6)*.095);
      angle = Math.sin(sweep) * 44;
      paintAim();
    }
    request = requestAnimationFrame(draw);
  }

  function shoot() {
    if (shot || !visible.has(lane) || trailer.open) return;
    const error = gap();
    const hit = error <= radius;
    const full = hit && streak%3 === 2;
    const dx = Math.sin(angle*radians), dy = -Math.cos(angle*radians);
    const distance = hit ? (targetX-originX)*dx - height*dy : (originY-66)/-dy;
    const x = originX+dx*distance, y = originY+dy*distance;
    const flight = reduced.matches ? 0 : hit ? .075 : .11;
    shot = {hit, full, error, x, y, start:targetX, elapsed:0, flight,
      recovery:reduced.matches ? .25 : full ? .79 : hit ? .56 : .17};
    lane.classList.remove('on-target');
    lane.classList.add('recovering');
    if (!reduced.matches) {
      $('.pistol').animate([{transform:'none'}, {transform:'translateY(8px) rotate(-6deg)',offset:.28},
        {transform:'translateY(-2px) rotate(2deg)',offset:.65},{transform:'none'}], 230);
      effect('circle', {r:7,fill:'#fffbd1',stroke:'#ffa700','stroke-width':3}, [
        {transform:'translate('+(originX+dx*85)+'px,'+(originY+dy*85)+'px)'},
        {transform:'translate('+x+'px,'+y+'px)'}
      ], flight*1000);
    }
  }

  // Hold a tap's displayed pose through release, but let native click
  // cancellation handle scroll gestures, drags and pointer cancellation.
  let blockedTap = false;
  lane.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    blockedTap = !!shot;
    if (!blockedTap) pressUntil = performance.now() + 300;
  });
  lane.addEventListener('pointercancel', () => { pressUntil = 0; });
  lane.addEventListener('click', e => {
    pressUntil = 0;
    if (e.detail === 0 || !blockedTap) shoot();
  });
  lane.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) shoot();
  });
  paintAim();

  const sections = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      target.classList.toggle('offstage', !isIntersecting);
      if (isIntersecting) {
        visible.add(target);
        if (target.matches('.reveal')) target.classList.add('arrive');
      } else visible.delete(target);
    }
    refreshMotion();
  }, {threshold:.08});
  [clip, lane, ...all('.hero, .steps, .reveal, .download')].forEach(el => sections.observe(el));
  reduced.addEventListener('change', refreshMotion);
  document.addEventListener('visibilitychange', refreshMotion);
  window.addEventListener('pageshow', refreshMotion);
})();
