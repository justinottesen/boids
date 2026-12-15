// Using https://webgpufundamentals.org/, the first tutorial on https://webgpu.org/ as a reference

import { mat4 } from 'https://wgpu-matrix.org/dist/3.x/wgpu-matrix.module.js';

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
        size: 64,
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
    function frame(now) {
        const dt = Math.min((now - lastTime) / 1000, 0.1)
        lastTime = now

        const projection = mat4.perspective(
            Math.PI / 3,
            canvas.width / canvas.height,
            0.1, 500
        );
        const view = mat4.lookAt(
            [0, 1.7, 0],  // Camera position
            [0, 1.7, -1],  // What camera looks at
            [0, 1, 0],  // Which way is up
        );
        const viewProj = mat4.multiply(projection, view);
        device.queue.writeBuffer(cameraBuffer, 0, viewProj);

        render();
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

}

main().catch(console.error)