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

    const bindGroup = device.createBindGroup({
        label: 'camera bind group',
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: cameraBuffer } },
        ],
    })

    function render() {
        // Get the current texture from the canvas context and
        // set it as the texture to render to.
        renderPassDescriptor.colorAttachments[0].view =
            context.getCurrentTexture().createView();

        // make a command encoder to start encoding commands
        const encoder = device.createCommandEncoder({ label: 'our encoder' });

        // make a render pass encoder to encode render specific commands
        const pass = encoder.beginRenderPass(renderPassDescriptor);
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(6);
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

        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

}

main().catch(console.error)