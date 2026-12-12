<script setup lang="ts">
import type { StudioToolIcon } from '#shared/studio-tools'

defineProps<{ tool?: StudioToolIcon }>()
</script>

<template>
  <svg class="studio-sky" viewBox="0 0 240 56" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
    <!-- Distant clouds, sunlight and stars. One unit is a pixel in the viewfinder. -->
    <g fill="var(--cloud)" opacity=".6">
      <path d="M12 19h9v-3h5v-3h9v2h4v3h11v2H12zM60 8h9V6h10v2h7v1H60zM114 16h4v-2h4v-2h7v2h5v1h3v2h-23zM219 7h5V5h7v1h9v2h-21z" />
      <path d="M0 48h12v-2h7v-3h5v-4h9v-3h12v2h6v4h4v-3h6v-5h4v-5h6v-3h13v2h6v3h3v6h9v3h7v5h7v-3h6v-4h9v-6h7v-3h13v4h5v4h18v-6h6v-3h7v-3h6v-4h10v4h8v2h9v-5h9v-4h11v38H0z" />
    </g>
    <path class="sun" fill="#ffdb79" d="M99 8h7v1h2v2h1v7h-2v2h-9v-2h-2v-7h1V9h2z" />
    <path class="moon" fill="#ffecad" d="M100 7h4v1h-2v3h-1v4h2v2h3v1h4v-1h2v2h-2v2h-2v1h-8v-1h-2v-2h-2v-2h-1v-6h2V9h3z" />
    <path fill="var(--cloud)" d="M76 22h10v-2h5v-3h10v2h5v2h10v2H76zM62 24h10v1H62z" />
    <path fill="#fff" d="M55 12h1v3h2v1h-2v3h-1v-3h-2v-1h2zM189 7h1v3h2v1h-2v3h-1v-3h-2v-1h2zM115 27h1v2h2v1h-2v2h-1v-2h-2v-1h2zM207 4h1v1h-1zM182 4h1v1h-1zM119 5h1v1h-1zM47 27h1v1h-1zM89 11h1v1h-1zM198 14h1v1h-1z" />
    <path fill="#ffce62" d="M131 22h2v2h2v2h-2v2h-2v-2h-2v-2h2zM209 13h1v2h2v1h-2v2h-1v-2h-2v-1h2z" />

    <!-- The camera sits between two banks of clouds. -->
    <path fill="var(--shade)" d="M53 56v-8h11v-4h10v-4h6v-4h8v-3h14v4h5v4h6v5h13v-4h9v-5h13v-2h41v3h8v-4h7v-4h13v-3h6v-4h7v-4h10v37z" />
    <g transform="translate(140 7)">
      <!-- Lens hood, eye cup and handle -->
      <path fill="#142f65" d="M0 12h3v2h5V9h3V7h4V3h3V1h16v2h3v5h6v6h5v-2h3v-2h3V8h7v23h-7v-2h-3v-2h-3v-2h-5v7h-4v3H8v-3H5V21H3v2H0z" />
      <path fill="#68a4ff" d="M1 14h2v7H1zM4 16h4v3H4zm13-8V4h2V3h14v1h2v4h-2V5H19v3zM44 16h5v7h-5z" />
      <path fill="#3373da" d="M50 15h3v-2h3v-2h2v17h-2v-2h-3v-2h-3z" />
      <path fill="#91f0ff" d="M59 10h1v19h-1zM50 15h3v-2h3v-2h1v3h-3v2h-4z" />
      <path fill="#213e89" d="M50 21h3v2h3v2h2v3h-2v-2h-3v-2h-3z" />
      <!-- Enamel body and chrome highlights -->
      <path fill="#3466d9" d="M7 12h3v-2h29v2h2v19h-3v2H10v-2H7z" />
      <path fill="#78b7ff" d="M7 12h3v-2h29v2h2v15h-2v2H9v-2H7z" />
      <path fill="#d7f3ff" d="M7 12h3v-2h29v2H10v2H7zM15 4h2v3h-2zM19 3h13v1H19z" />
      <path fill="#152e62" d="M10 14h2v-1h20v1h2v13h-2v1H12v-1h-2zM35 15h5v5h-5zM36 22h3v1h-3zm0 3h3v1h-3zM11 30h8v1h-8z" />
      <path fill="#ff6457" d="M36 16h3v3h-3z" />
      <path fill="#fff2bc" d="M36 16h1v1h-1z" />
      <path fill="#e6faff" d="M12 15h20v11H12z" />
      <!-- Restore the Studio play / record mark when no shortcut is in focus. -->
      <g fill="#205ed4">
        <path v-if="tool === 'volume-2'" d="M14 19h2v3h-2zm3-2h2v7h-2zm3-1h2v9h-2zm3 3h2v3h-2zm3-2h2v7h-2zm3 2h1v3h-1z" />
        <path v-else-if="tool === 'activity'" d="M13 21h4v-3h2v3h2v-5h2v7h2v-4h2v2h4v1h-5v-1h-1v4h-3v-2h-2v-1h-2v-1h-1v1h-4z" />
        <path v-else-if="tool === 'smartphone'" fill-rule="evenodd" d="M19 16h6v9h-6zm1 1v6h4v-6zM14 16h4v1h-3v2h-1zm0 9v-3h1v2h3v1zm16-9v3h-1v-2h-3v-1zm0 9h-4v-1h3v-2h1z" />
        <path v-else-if="tool === 'cloud-sync'" d="M16 17h8v-2l4 3-4 3v-2h-8zm12 7h-8v2l-4-3 4-3v2h8z" />
        <path v-else fill-rule="evenodd" d="M16 17h12v1h2v5h-2v1H16v-1h-2v-5h2zm1 1v5h10v-5zm2 0.5 3 2-3 2zm4 1h2v2h-2z" />
      </g>
      <path fill="#142f65" d="M15 35h15v3H15z" />
    </g>
    <path fill="var(--cloud)" d="M0 56v-4h18v-3h17v-3h7v-2h13v3h6v3h12v-3h9v-3h10v1h6v3h9v3h11v-3h8v-5h5v-3h5v-3h12v2h5v4h7v2h17v-3h7v-3h5v-3h11v2h6v3h6v-6h6v-4h6v-2h13v3h3v24z" />
    <path fill="var(--shine)" d="M65 56v-3h18v-2h10v3h8v2zm42 0v-2h12v-3h8v-3h9v-2h7v3h9v3h6v2h10v-2h13v-3h6v-2h9v1h6v2h8v-4h9v-4h8v-2h13v16z" />
  </svg>
</template>

<style scoped>
.studio-sky {
  position: absolute;
  pointer-events: none;
  right: 0;
  bottom: 0;
  width: auto;
  height: 100%;
  --cloud: light-dark(#f5fbff, #33548d);
  --shade: light-dark(#b3dbff, #243d72);
  --shine: light-dark(#fff, #46659f);
  mask-image: linear-gradient(to right, transparent, black 28%);
}

.moon, :global(.dark .studio-sky .sun) { display: none; }
:global(.dark .studio-sky .moon) { display: block; }
</style>
