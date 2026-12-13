/**
 * Three.js Interactive 3D Neural Brain / Constellation for the MindFlow AI Landing Hero.
 * Respects prefers-reduced-motion and falls back cleanly to a 2D Canvas neural mesh if WebGL/Three is unavailable.
 */
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('hero-3d-canvas');
  if (!container) return;

  const reduced = window.MindFlow && window.MindFlow.prefersReducedMotion();

  // Lottie pulse badge initialization if available
  const lottieEl = document.getElementById('hero-lottie-pulse');
  if (lottieEl && typeof window.lottie !== 'undefined' && window.MINDFLOW_LOTTIE_ORBIT && !reduced) {
    window.lottie.loadAnimation({
      container: lottieEl,
      renderer: 'svg',
      loop: true,
      autoplay: true,
      animationData: window.MINDFLOW_LOTTIE_ORBIT,
    });
  }

  function renderFallback2D() {
    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full';
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = container.clientWidth || 460;
      canvas.height = container.clientHeight || 420;
    };
    resize();
    window.addEventListener('resize', resize);

    const nodes = Array.from({ length: 28 }, (_, i) => {
      const angle = (i / 28) * Math.PI * 2;
      const radius = 65 + (i % 3) * 38;
      return {
        bx: Math.cos(angle) * radius,
        by: Math.sin(angle) * radius * 0.8,
        phase: i * 0.5,
      };
    });

    let t = 0;
    function frame() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;

      const pts = nodes.map((n) => ({
        x: cx + n.bx + Math.sin(t + n.phase) * (reduced ? 0 : 8),
        y: cy + n.by + Math.cos(t * 0.8 + n.phase) * (reduced ? 0 : 6),
      }));

      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 115) {
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.strokeStyle = `rgba(34, 211, 238, ${0.32 * (1 - dist / 115)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      pts.forEach((p, idx) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, idx % 4 === 0 ? 4.2 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = idx % 2 === 0 ? '#22d3ee' : '#a855f7';
        ctx.fill();
      });

      if (!reduced) {
        t += 0.018;
        requestAnimationFrame(frame);
      }
    }
    frame();
  }

  if (typeof window.THREE === 'undefined') {
    renderFallback2D();
    return;
  }

  try {
    const THREE = window.THREE;
    const width = container.clientWidth || 480;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.z = 5.4;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    // Build neural sphere points
    const nodeCount = 68;
    const positions = [];
    const nodeMeshes = [];
    const nodeGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const purpleMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const mats = [cyanMat, blueMat, purpleMat];

    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 1.65 + (i % 3) * 0.22;
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta) * 0.88;
      const z = r * Math.cos(phi);
      positions.push(new THREE.Vector3(x, y, z));

      const mesh = new THREE.Mesh(nodeGeo, mats[i % mats.length]);
      mesh.position.set(x, y, z);
      group.add(mesh);
      nodeMeshes.push(mesh);
    }

    // Synaptic connections
    const linePoints = [];
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        if (positions[i].distanceTo(positions[j]) < 1.18) {
          linePoints.push(positions[i].x, positions[i].y, positions[i].z);
          linePoints.push(positions[j].x, positions[j].y, positions[j].z);
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePoints, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
    });
    const connections = new THREE.LineSegments(lineGeo, lineMat);
    group.add(connections);

    // Outer orbital ring
    const ringGeo = new THREE.TorusGeometry(2.35, 0.012, 8, 90);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.35,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.6;
    group.add(ring);

    // Inner glowing core
    const coreGeo = new THREE.IcosahedronGeometry(0.65, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    let targetRotX = 0.12;
    let targetRotY = 0;

    container.addEventListener('pointermove', (e) => {
      if (reduced) return;
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetRotY = nx * 0.45;
      targetRotX = ny * 0.35;
    });

    const clock = new THREE.Clock();
    function animate() {
      const elapsed = clock.getElapsedTime();
      if (!reduced) {
        group.rotation.y += 0.0035 + (targetRotY - group.rotation.y) * 0.03;
        group.rotation.x += (targetRotX - group.rotation.x) * 0.03;
        core.rotation.y = -elapsed * 0.45;
        ring.rotation.z = elapsed * 0.22;
        nodeMeshes.forEach((m, idx) => {
          const s = 1 + Math.sin(elapsed * 2.2 + idx * 0.4) * 0.18;
          m.scale.set(s, s, s);
        });
      }
      renderer.render(scene, camera);
      if (!reduced) requestAnimationFrame(animate);
    }
    animate();

    window.addEventListener('resize', () => {
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
  } catch {
    renderFallback2D();
  }
});
