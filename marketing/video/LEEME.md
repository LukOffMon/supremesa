# Video de 30 s: Supremesa

`supremesa-30s.mp4`: vertical 1080×1920, 30 fps, audio AAC a −14 LUFS (WhatsApp, Reels, TikTok, Shorts).

Todo es original:
- **Imagen**: escenas en HTML animadas cuadro por cuadro (`escenas.html`, `frames.js`).
- **Voz**: Piper TTS, voz `es_MX-claude-high` (licencia Apache-2.0), guion en `lineas.txt`.
- **Música y efectos**: sintetizados con código (`musica.py`), sin muestras de terceros.

## Volver a generarlo
```bash
pip install piper-tts numpy
# voz (una vez): es_MX-claude-high.onnx y .onnx.json desde huggingface.co/rhasspy/piper-voices (es/es_MX/claude/high)
i=0; while IFS= read -r l; do i=$((i+1)); echo "$l" | python3 -m piper -m es_MX-claude-high.onnx -f l$i.wav --length-scale 0.9; done < lineas.txt
python3 musica.py            # musica.wav y sfx.wav
node frames.js               # video.mp4 (requiere Playwright)
```
La mezcla (voz con EQ y compresión, música que baja cuando habla la voz, normalizado a −14 LUFS) está en el historial del proyecto; los tiempos de cada frase son 0.25, 5.10, 11.12, 16.87, 22.35 y 25.69 s.
