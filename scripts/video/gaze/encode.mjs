import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import process from 'node:process'

const output = 'Gaze.mp4'
const temp = `temp-${Date.now()}.mp4`
if (fs.existsSync(output))
  throw new Error('Output already exists')
const child = spawn('ffmpeg', ['-nostdin', '-n', '-v', 'error', '-progress', 'pipe:1', '-nostats', '-framerate', '24', '-start_number', '1', '-i', 'frames/%04d.png', '-i', 'music.m4a', '-vf', fs.readFileSync('grade.txt', 'utf8').trim(), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-threads', '5', '-crf', '15', '-g', '48', '-c:a', 'copy', '-movflags', '+faststart', '-t', '9', temp], { stdio: ['ignore', 'pipe', 'inherit'] })
let reason = ''
let last = Date.now()
const start = last
let progress = -1
let buf = ''
function stop(r) {
  if (!reason) {
    reason = r
    child.kill('SIGINT')
  }
}
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => stop(sig))
const timer = setInterval(() => {
  if (Date.now() - start > 180000 || Date.now() - last > 35000)
    stop('deadline')
}, 1000)
child.stdout.on('data', (d) => {
  const lines = (buf + d).split('\n')
  buf = lines.pop()
  for (const l of lines) {
    if (l.startsWith('out_time_us=')) {
      const t = Number(l.split('=')[1])
      if (t > 9041667)
        stop('overrun')
      if (t > progress) {
        progress = t
        last = Date.now()
      }
    }
  }
})
const code = await new Promise(resolve => child.on('close', resolve))
clearInterval(timer)
console.log({ pid: child.pid, code, reason, progress, target: 9 })
if (code || reason || progress < 0)
  throw new Error('encode failed')
const { streams, format } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration,nb_frames,avg_frame_rate,width,height:format=duration', '-of', 'json', temp]))
console.log({ streams, format })
const [v, a] = streams
if (![v, a, format].every(x => Math.abs(+x?.duration - 9) < 1 / 24) || v.width !== 1920 || v.height !== 1080 || v.avg_frame_rate !== '24/1' || +v.nb_frames !== 216 || a.codec_type !== 'audio')
  throw new Error('QC')
fs.renameSync(temp, output)
