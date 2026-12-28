def lecture(width):
    return f"""<title>Lecture</title>
      <div id="movie_player"><video muted autoplay></video><div class="ytp-right-controls"></div></div>
      <script>
        const canvas = document.createElement('canvas');
        canvas.width = {width};
        canvas.height = {width} / 2;
        const ctx = canvas.getContext('2d');
        setInterval(() => {{
          ctx.fillStyle = 'red';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }}, 50);
        document.querySelector('video').srcObject = canvas.captureStream(20);
      </script>"""
