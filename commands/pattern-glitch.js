const fs = require('fs');
const path = require('path');
const PNG = require('pngjs').PNG;
const jpeg = require('jpeg-js');

function seededRandom(seed) {
    let state = 2166136261;
    String(seed).split('').forEach(ch => {
        state ^= ch.charCodeAt(0);
        state = Math.imul(state, 16777619);
    });
    return function () {
        state += 0x6D2B79F5;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function loadImage(filename) {
    const data = fs.readFileSync(filename);
    if (/\.jpe?g$/i.test(filename)) return jpeg.decode(data, {useTArray: true});
    return PNG.sync.read(data);
}

const palettes = {
    neon: [[255, 0, 180], [90, 0, 255], [0, 220, 255], [0, 255, 100], [255, 245, 0]],
    cyber: [[10, 10, 40], [0, 90, 255], [0, 255, 220], [255, 0, 120], [255, 255, 255]],
    fire: [[20, 0, 40], [120, 0, 80], [255, 20, 0], [255, 180, 0], [255, 255, 180]],
    acid: [[20, 0, 50], [100, 0, 255], [0, 255, 100], [220, 255, 0], [255, 255, 255]]
};

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function paletteColor(palette, value) {
    value = clamp(value, 0, 255);
    const scaled = (value / 255) * (palette.length - 1);
    const low = Math.floor(scaled);
    const high = Math.min(palette.length - 1, low + 1);
    const amount = scaled - low;
    return palette[low].map((channel, index) => channel + (palette[high][index] - channel) * amount);
}

module.exports = {
    command: 'pattern-glitch',
    desc: 'recolor similar luminance and edge patterns while preserving image structure',
    builder: function (yargs) {
        return yargs.options({
            seed: { alias: 's', describe: 'seed for reproducible results', default: 'byebyte-pattern', type: 'string' },
            palette: { alias: 'p', describe: 'alternative palette: neon, cyber, fire, or acid', default: 'neon', type: 'string' },
            intensity: { alias: 'I', describe: 'color transformation intensity from 0 to 1', default: 0.75, type: 'number' }
        }).example('$0 pattern-glitch -i input.png -o output.png --seed dada --palette neon');
    },
    handler: function (argv) {
        const input = path.resolve(process.cwd(), argv.i || argv.input);
        const output = path.resolve(process.cwd(), argv.o || argv.output);
        if (!argv.i && !argv.input) throw new Error('input is required');
        if (!argv.o && !argv.output) throw new Error('output is required');
        const palette = palettes[argv.palette];
        if (!palette) throw new Error('unknown palette: ' + argv.palette);
        const image = loadImage(input);
        const source = Buffer.from(image.data);
        const random = seededRandom(argv.seed);
        const intensity = clamp(argv.intensity, 0, 1);
        const width = image.width;
        const height = image.height;
        const luminance = new Float32Array(width * height);
        const groups = {};

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const pixel = (y * width + x) * 4;
                luminance[y * width + x] = 0.2126 * source[pixel] + 0.7152 * source[pixel + 1] + 0.0722 * source[pixel + 2];
            }
        }

        // Similar luminance + edge patterns share one deterministic alternate color.
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const index = y * width + x;
                const left = luminance[y * width + Math.max(0, x - 1)];
                const right = luminance[y * width + Math.min(width - 1, x + 1)];
                const up = luminance[Math.max(0, y - 1) * width + x];
                const down = luminance[Math.min(height - 1, y + 1) * width + x];
                const edge = clamp(Math.round((Math.abs(right - left) + Math.abs(down - up)) / 32), 0, 7);
                const tone = Math.min(15, Math.floor(luminance[index] / 16));
                const key = tone + ':' + edge;
                if (!groups[key]) groups[key] = paletteColor(palette, luminance[index] + (random() - 0.5) * 35);
            }
        }

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const index = y * width + x;
                const pixel = index * 4;
                const left = luminance[y * width + Math.max(0, x - 1)];
                const right = luminance[y * width + Math.min(width - 1, x + 1)];
                const up = luminance[Math.max(0, y - 1) * width + x];
                const down = luminance[Math.min(height - 1, y + 1) * width + x];
                const edge = clamp(Math.round((Math.abs(right - left) + Math.abs(down - up)) / 32), 0, 7);
                const tone = Math.min(15, Math.floor(luminance[index] / 16));
                const color = groups[tone + ':' + edge];
                const original = [source[pixel], source[pixel + 1], source[pixel + 2]];
                for (let channel = 0; channel < 3; channel++) {
                    image.data[pixel + channel] = Math.round(original[channel] * (1 - intensity) + color[channel] * intensity);
                }
                image.data[pixel + 3] = source[pixel + 3];
            }
        }
        fs.writeFileSync(output, PNG.sync.write(image));
        console.log('Applied pattern-aware palette glitch and wrote to ' + output + '.');
    }
};
