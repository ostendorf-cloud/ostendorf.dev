<!-- SPDX-License-Identifier: Apache-2.0 -->
<script setup lang="ts">
// These rack positions use the coordinate systems of the two server-room stills.
const views = [
  {
    name: 'wide',
    box: '0 0 1600 936',
    lights: [
      [500, 224, 2], [1097, 245, 2], [453, 234, 2], [453, 469, 2], [450, 620, 2],
      [1157, 492, 2], [379, 345, 2], [1225, 135, 2], [1217, 577, 2], [299, 605, 3],
      [1306, 170, 3], [1296, 573, 3], [204, 343, 3], [204, 673, 3], [1402, 193, 3],
      [1390, 598, 3], [105, 155, 4], [91, 368, 4], [83, 853, 4], [1495, 498, 4],
    ],
  },
  {
    name: 'narrow',
    box: '0 0 600 870',
    lights: [
      [199, 349, 1], [401, 424, 1], [181, 331, 1], [180, 412, 1], [419, 397, 1],
      [420, 434, 1], [157, 315, 1], [157, 430, 1], [443, 447, 1], [132, 340, 1],
      [130, 434, 1], [468, 319, 1], [465, 453, 1], [97, 264, 1], [102, 462, 1],
      [503, 376, 1], [59, 236, 2], [61, 517, 2], [539, 341, 2], [534, 400, 2],
      [22, 244, 2], [13, 503, 2], [584, 310, 2], [581, 467, 2],
    ],
  },
]
</script>

<template>
  <svg
    v-for="view in views"
    :key="view.name"
    class="server-lights"
    :data-rack="view.name"
    :viewBox="view.box"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden="true"
  >
    <circle v-for="([x, y, radius], index) in view.lights" :key="index" :cx="x" :cy="y" :r="radius" />
  </svg>
</template>
