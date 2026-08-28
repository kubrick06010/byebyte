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
    if (/\.jpe?g$/i.test(filename)) {
        return jpeg.decode(data, {useTArray: true});
    }
    return PNG.sync.read(data);
}

function savePng(filename, image) {
    fs.writeFileSync(filename, PNG.sync.write(image));
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

module.exports = {
    command: 'glitch',
    desc: 'apply deterministic RGB channel-shift bands and export a PNG',
    builder: function (yargs) {
        return yargs.options({
            seed: { alias: 's', describe: 'seed for reproducible results', default: 'byebyte', type: 'string' },
            intensity: { alias: 'I', describe: 'effect intensity from 0 to 1', default: 0.45, type: 'number' },
            bands: { alias: 'b', describe: 'number of horizontal bands', default: 8, type: 'number' },
            shift: { alias: 'x', describe: 'maximum channel displacement in pixels', default: 40, type: 'number' }
        }).example('$0 glitch -i input.jpg -o output.png --seed dada --intensity 0.5');
    },
    handler: function (argv) {
        const input = path.resolve(process.cwd(), argv.i || argv.input);
        const output = path.resolve(process.cwd(), argv.o || argv.output);
        if (!argv.i && !argv.input) throw new Error('input is required');
        if (!argv.o && !argv.output) throw new Error('output is required');
        const image = loadImage(input);
        const intensity = clamp(argv.intensity, 0, 1);
        const bands = Math.max(0, Math.floor(argv.bands));
        const maxShift = Math.max(0, Math.floor(argv.shift * intensity));
        const random = seededRandom(argv.seed);
        const source = Buffer.from(image.data);
        const width = image.width;
        const height = image.height;

        for (let band = 0; band < bands; band++) {
            const y = Math.floor(random() * height);
            const bandHeight = Math.max(1, Math.floor(random() * Math.max(1, height * 0.035 * intensity)));
            const redShift = Math.floor((random() * 2 - 1) * maxShift);
            const greenShift = Math.floor((random() * 2 - 1) * maxShift);
            const blueShift = Math.floor((random() * 2 - 1) * maxShift);
            for (let row = y; row < Math.min(height, y + bandHeight); row++) {
                for (let x = 0; x < width; x++) {
                    const dst = (row * width + x) * 4;
                    const channel = (offset) => {
                        const sourceX = clamp(x + offset, 0, width - 1);
                        return source[(row * width + sourceX) * 4];
                    };
                    image.data[dst] = channel(redShift);
                    image.data[dst + 1] = channel(greenShift);
                    image.data[dst + 2] = channel(blueShift);
                    image.data[dst + 3] = source[dst + 3];
                }
            }
        }
        savePng(output, image);
        console.log('Applied deterministic glitch bands and wrote to ' + output + '.');
    }
};
