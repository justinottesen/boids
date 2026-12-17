// Using https://webgpufundamentals.org/, the first tutorial on https://webgpu.org/ as a reference

import { mat4, vec3 } from 'https://wgpu-matrix.org/dist/3.x/wgpu-matrix.module.js';

// Fetch a WGSL file that sits next to this script.
async function loadShader(name) {
    const response = await fetch(new URL(name, import.meta.url));
    if (!response.ok) {
        throw new Error(`failed to load shader ${name}: ${response.status} ${response.statusText}`);
    }
    return response.text();
}

async function main() {
    const adapter = await navigator.gpu?.requestAdapter();
    const device = await adapter?.requestDevice();
    if (!device) {
        throw new Error("no GPU adapter")
    }

    const canvas = document.querySelector('canvas');
    const observer = new ResizeObserver(entries => {
        const size = entries[0].contentBoxSize[0];
        const max = device.limits.maxTextureDimension2D;
        canvas.width = Math.max(1, Math.min(size.inlineSize, max));
        canvas.height = Math.max(1, Math.min(size.blockSize, max));
    });
    observer.observe(canvas);

    const context = canvas.getContext('webgpu')
    const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({
        device,
        format: presentationFormat
    });

    const module = device.createShaderModule({
        label: 'floor shader',
        code: await loadShader('floor.wgsl'),
    });

    const pipeline = device.createRenderPipeline({
        label: 'floor pipeline',
        layout: 'auto',
        vertex: {
            module,
        },
        fragment: {
            module,
            targets: [{ format: presentationFormat }],
        },
    });

    const boidModule = device.createShaderModule({
        label: 'boid shader',
        code: await loadShader('boids.wgsl'),
    });

    const boidPipeline = device.createRenderPipeline({
        label: 'boid pipeline',
        layout: 'auto',
        vertex: { module: boidModule },
        fragment: {
            module: boidModule,
            targets: [{ format: presentationFormat }],
        }
    });

    const simModule = device.createShaderModule({
        label: 'simulation shader',
        code: await loadShader('simulate.wgsl'),
    });

    const simPipeline = device.createComputePipeline({
        label: 'simulation pipeline',
        layout: 'auto',
        compute: { module: simModule },
    });

    const renderPassDescriptor = {
        label: 'our basic canvas renderPass',
        colorAttachments: [
            {
                // view: <- to be filled out when we render
                clearValue: [0.5, 0.8, 0.9, 1],
                loadOp: 'clear',
                storeOp: 'store',
            },
        ],
    };

    const cameraBuffer = device.createBuffer({
        label: 'camera uniform',
        size: 144,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const BOID_COUNT = 100;
    const BOID_FLOATS = 8; // pos.xyz and vel.xyz with padding

    const boidBuffers = [0, 1].map(i => device.createBuffer({
        label: `boids ${i}`,
        size: BOID_COUNT * BOID_FLOATS * 4,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    }));

    const simBuffer = device.createBuffer({
        label: 'simulation uniuform',
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const initial = new Float32Array(BOID_COUNT * BOID_FLOATS);
    for (let i = 0; i < BOID_COUNT; i++) {
        const o = i * BOID_FLOATS;
        initial[o + 0] = (Math.random() - 0.5) * 20;   // x
        initial[o + 1] = 2 + Math.random() * 8;        // y, above the floor
        initial[o + 2] = -5 - Math.random() * 20;      // z, in front of the camera
        initial[o + 4] = (Math.random() - 0.5) * 6;
        initial[o + 5] = (Math.random() - 0.5) * 6;
        initial[o + 6] = (Math.random() - 0.5) * 6;
    }
    device.queue.writeBuffer(boidBuffers[0], 0, initial)

    const bindGroup = device.createBindGroup({
        label: 'camera bind group',
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: cameraBuffer } },
        ],
    });

    const boidBindGroups = boidBuffers.map((buffer, i) => device.createBindGroup({
        label: `boid render bind group ${i}`,
        layout: boidPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: cameraBuffer } },
            { binding: 1, resource: { buffer: buffer } }
        ],
    }));

    const simBindGroups = [0, 1].map(i => device.createBindGroup({
        label: `simulation bind group ${i}`,
        layout: simPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: simBuffer } },
            { binding: 1, resource: { buffer: boidBuffers[i] } },
            { binding: 2, resource: { buffer: boidBuffers[1 - i] } },
        ],
    }));

    let current = 0;

    function render() {
        // Get the current texture from the canvas context and
        // set it as the texture to render to.
        renderPassDescriptor.colorAttachments[0].view =
            context.getCurrentTexture().createView();

        // make a command encoder to start encoding commands
        const encoder = device.createCommandEncoder({ label: 'our encoder' });

        const simPass = encoder.beginComputePass({ label: `simulation pass` });
        simPass.setPipeline(simPipeline);
        simPass.setBindGroup(0, simBindGroups[current]);
        simPass.dispatchWorkgroups(Math.ceil(BOID_COUNT / 64));
        simPass.end();
        current = 1 - current;

        // make a render pass encoder to encode render specific commands
        const pass = encoder.beginRenderPass(renderPassDescriptor);
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(6);
        pass.setPipeline(boidPipeline);
        pass.setBindGroup(0, boidBindGroups[current]);
        pass.draw(3, BOID_COUNT);
        pass.end();

        const commandBuffer = encoder.finish();
        device.queue.submit([commandBuffer]);
    }

    let lastTime = performance.now();

    const camera = {
        position: vec3.create(0, 1.7, 0),
        yaw: 0,
        pitch: 0,
    };

    const keys = new Set();
    window.addEventListener('keydown', e => keys.add(e.code));
    window.addEventListener('keyup', e => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());

    canvas.addEventListener('click', () => canvas.requestPointerLock());
    canvas.addEventListener('mousemove', e => {
        if (document.pointerLockElement !== canvas) { return; }
        const sensitivity = 0.002;
        camera.yaw -= e.movementX * sensitivity
        camera.pitch -= e.movementY * sensitivity
        const limit = Math.PI / 2 - 0.001;
        camera.pitch = Math.max(-limit, Math.min(limit, camera.pitch));
    })

    function frame(now) {
        const dt = Math.min((now - lastTime) / 1000, 0.1)
        lastTime = now

        const projection = mat4.perspective(
            Math.PI / 3,
            canvas.width / canvas.height,
            0.1, 500
        );
        const forward = [
            -Math.sin(camera.yaw) * Math.cos(camera.pitch),
            Math.sin(camera.pitch),
            -Math.cos(camera.yaw) * Math.cos(camera.pitch),
        ]
        const right = [Math.cos(camera.yaw), 0, -Math.sin(camera.yaw)];

        const step = 5 * dt;
        const p = camera.position;
        if (keys.has('KeyW')) vec3.addScaled(p, forward, step, p);
        if (keys.has('KeyS')) vec3.addScaled(p, forward, -step, p);
        if (keys.has('KeyD')) vec3.addScaled(p, right, step, p);
        if (keys.has('KeyA')) vec3.addScaled(p, right, -step, p);
        if (keys.has('Space')) p[1] += step;
        if (keys.has('ShiftLeft')) p[1] -= step;
        p[1] = Math.max(1, p[1])

        const view = mat4.lookAt(p, vec3.add(p, forward), [0, 1, 0]);
        const viewProj = mat4.multiply(projection, view);
        const cameraData = new Float32Array(36);
        cameraData.set(viewProj, 0);
        cameraData.set(mat4.inverse(viewProj), 16);
        cameraData.set(p, 32);
        device.queue.writeBuffer(cameraBuffer, 0, cameraData);
        device.queue.writeBuffer(simBuffer, 0, new Float32Array([p[0], p[1], p[2], dt]));

        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

}

main().catch(console.error)