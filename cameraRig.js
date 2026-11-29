/**
 * cameraRig.js — câmera orbital 360° com amortecimento (damping).
 *
 * Por que não usar OrbitControls? Porque aqui precisamos:
 *  - de um "alvo" (goal) separado do estado atual, para animar até ângulos do menu;
 *  - de o caminho mais curto no giro (ex.: de 350° para 10° passa por 0°, não volta 340°);
 *  - de rolagem girando o cenário (pedido do projeto) e Shift/pinça para zoom.
 *
 * A cada quadro o estado atual se aproxima do alvo com interpolação exponencial:
 *   atual += (alvo - atual) * (1 - e^(-lambda * dt))
 * Isso é independente da taxa de quadros (60 Hz ou 144 Hz ficam iguais).
 */
import { Vector3, MathUtils } from 'three';

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // normaliza para -PI..PI

export class CameraRig {
  constructor(camera, dom, opts) {
    this.camera = camera;
    this.dom = dom;
    this.o = opts;
    this.target = new Vector3().fromArray(opts.target);

    const s = opts.start;
    this.theta = s.theta; this.phi = s.phi; this.radius = s.radius;   // estado atual
    this.goal = { theta: s.theta, phi: s.phi, radius: s.radius };     // estado desejado

    this.velocity = 0;       // inércia horizontal após soltar o arrasto (rad/s)
    this.flying = false;     // true enquanto viaja até um item do menu
    this.lastInput = performance.now();
    this.pointers = new Map();
    this.onUserInput = null; // callback opcional (ex.: esconder dica)
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._bindEvents();
    this._apply();
  }

  /** Viaja suavemente até um ponto de vista { theta, phi?, radius? } */
  flyTo(view) {
    // caminho mais curto: soma só a diferença normalizada ao ângulo atual
    this.goal.theta = this.theta + wrapAngle(view.theta - this.theta);
    if (view.phi !== undefined) this.goal.phi = view.phi;
    if (view.radius !== undefined) this.goal.radius = view.radius;
    this._clampGoal();
    this.velocity = 0;
    this.flying = true;
    this.lastInput = performance.now();
  }

  /** Chame uma vez por quadro com dt em segundos */
  update(dt) {
    dt = Math.min(dt, 0.1); // evita saltos quando a aba volta do segundo plano
    const o = this.o;
    const now = performance.now();

    // inércia depois de soltar o arrasto
    if (!this.dragging && Math.abs(this.velocity) > 1e-4) {
      this.goal.theta += this.velocity * dt;
      this.velocity *= Math.exp(-o.inertia * dt);
    }

    // giro automático quando o usuário fica parado
    const idle = now - this.lastInput > o.autoRotate.delay;
    if (o.autoRotate.enabled && !this.reducedMotion && idle && !this.flying && !this.dragging) {
      this.goal.theta += o.autoRotate.speed * dt;
    }

    const lambda = this.flying ? (this.reducedMotion ? 14 : o.flyDamping) : o.damping;
    const k = 1 - Math.exp(-lambda * dt);
    this.theta += (this.goal.theta - this.theta) * k;
    this.phi += (this.goal.phi - this.phi) * k;
    this.radius += (this.goal.radius - this.radius) * k;

    if (this.flying) {
      const done =
        Math.abs(this.goal.theta - this.theta) < 0.002 &&
        Math.abs(this.goal.phi - this.phi) < 0.002 &&
        Math.abs(this.goal.radius - this.radius) < 0.02;
      if (done) { this.flying = false; this.lastInput = now; }
    }

    this._apply();
  }

  /** Ângulo horizontal atual normalizado (útil para a bússola) */
  get heading() { return wrapAngle(this.theta); }

  // ---------------------------------------------------------------- internos

  _apply() {
    const { theta, phi, radius, target } = this;
    const sinPhi = Math.sin(phi);
    this.camera.position.set(
      target.x + radius * sinPhi * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * sinPhi * Math.cos(theta),
    );
    this.camera.lookAt(target);
  }

  _clampGoal() {
    const l = this.o.limits;
    this.goal.phi = MathUtils.clamp(this.goal.phi, l.minPhi, l.maxPhi);
    this.goal.radius = MathUtils.clamp(this.goal.radius, l.minRadius, l.maxRadius);
  }

  _touched() {
    this.lastInput = performance.now();
    this.flying = false;
    if (this.onUserInput) this.onUserInput();
  }

  _bindEvents() {
    const el = this.dom;
    const o = this.o;
    // ignora gestos que começam em elementos de interface
    const isUI = (t) => t instanceof Element && t.closest('.hotspot, .panel, button, a, input, textarea');

    el.addEventListener('pointerdown', (e) => {
      if (isUI(e.target)) return;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
      this.dragging = true;
      this.velocity = 0;
      this.pinch = 0;
      el.classList.add('is-dragging');
      this._touched();
    });

    el.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      const dtMs = Math.max(e.timeStamp - p.t, 8);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });

      if (this.pointers.size === 1) {
        const dTheta = -dx * o.dragSpeed;
        this.goal.theta += dTheta;
        this.goal.phi -= dy * o.dragSpeed;
        // velocidade suavizada para a inércia
        this.velocity = this.velocity * 0.6 + (dTheta / (dtMs / 1000)) * 0.4;
      } else if (this.pointers.size === 2) {
        // pinça com dois dedos = zoom
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.goal.radius *= this.pinch / dist;
        this.pinch = dist;
      }
      this._clampGoal();
      this.lastInput = performance.now();
    });

    const end = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.dragging = false;
        el.classList.remove('is-dragging');
      }
      this.pinch = 0;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);

    el.addEventListener('wheel', (e) => {
      if (isUI(e.target) && e.target.closest('.panel')) return; // deixa o painel rolar
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : 1;          // linhas → pixels
      const d = (e.deltaY || e.deltaX) * unit;
      if (e.shiftKey || e.ctrlKey) {
        // Shift + rolagem, ou pinça no trackpad (chega como ctrl + wheel) = zoom
        this.goal.radius *= Math.exp(d * 0.0015);
      } else {
        this.goal.theta += d * o.wheelSpeed;
      }
      this._clampGoal();
      this._touched();
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof Element && e.target.closest('input, textarea')) return;
      let used = true;
      switch (e.key) {
        case 'ArrowLeft':  this.goal.theta -= o.keyStep; break;
        case 'ArrowRight': this.goal.theta += o.keyStep; break;
        case 'ArrowUp':    this.goal.phi -= o.keyStep * 0.5; break;
        case 'ArrowDown':  this.goal.phi += o.keyStep * 0.5; break;
        case '+': case '=': this.goal.radius *= 0.88; break;
        case '-': case '_': this.goal.radius *= 1.12; break;
        default: used = false;
      }
      if (used) { e.preventDefault(); this._clampGoal(); this._touched(); }
    });
  }
}
