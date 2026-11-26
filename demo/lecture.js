// A made-up lecture drawn on a canvas and played through a <video>, so the
// extension has a real video element to capture.
(function () {
  const W = 1280, H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const start = performance.now();

  const slides = [
    { title: 'Paging', lines: ['Memory is split into fixed-size frames', 'A process sees pages; the page table maps', 'page number -> frame number', 'No external fragmentation'] },
    { title: 'Address translation', lines: ['Virtual address = page number + offset', 'Page size 4 KB -> offset is 12 bits', '32-bit address -> 2^20 page table entries', 'Every access needs the table: slow?'] },
    { title: 'TLB', lines: ['Small cache of recent translations', 'Hit: one memory access', 'Miss: walk the page table, then fill the TLB', 'Effective access time = h*t + (1-h)*2t'] },
  ];

  function draw(now) {
    const t = Math.max(0, now - start) / 1000;
    const slide = slides[Math.floor(t / 8) % slides.length];
    ctx.fillStyle = '#f7f5ef'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1d3557'; ctx.fillRect(0, 0, W, 110);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 52px Georgia, serif'; ctx.fillText(slide.title, 60, 75);
    ctx.font = '20px system-ui, sans-serif'; ctx.fillText('Operating Systems, lecture 7', W - 330, 70);
    ctx.fillStyle = '#222'; ctx.font = '34px system-ui, sans-serif';
    const shown = Math.min(slide.lines.length, 1 + Math.floor((t % 8) / 1.6));
    slide.lines.slice(0, shown).forEach((line, i) => ctx.fillText('•  ' + line, 80, 200 + i * 70));

    // page table sketch
    ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 3; ctx.font = '24px monospace';
    for (let i = 0; i < 4; i++) {
      ctx.strokeRect(820, 470 + i * 50, 120, 50); ctx.fillStyle = '#1d3557'; ctx.fillText(String(i), 870, 503 + i * 50);
      ctx.strokeRect(1060, 470 + i * 50, 120, 50); ctx.fillText(String([5, 2, 7, 0][i]), 1110, 503 + i * 50);
    }
    ctx.fillText('page', 845, 455); ctx.fillText('frame', 1080, 455);
    const row = Math.floor(t * 1.5) % 4;
    ctx.strokeStyle = '#e63946'; ctx.beginPath(); ctx.moveTo(945, 495 + row * 50); ctx.lineTo(1055, 495 + row * 50); ctx.stroke();

    // a pointer that moves, so it's clear the video is playing
    ctx.fillStyle = '#e63946'; ctx.beginPath();
    ctx.arc(110 + (Math.sin(t) + 1) * 300, 640, 10, 0, Math.PI * 2); ctx.fill();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  const video = document.getElementById('lecture');
  video.srcObject = canvas.captureStream(30);
  video.play().catch(() => {});
})();
