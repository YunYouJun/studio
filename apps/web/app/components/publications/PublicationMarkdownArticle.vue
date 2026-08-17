<script setup lang="ts">
import type { MarkdownInlineToken } from '../../utils/markdown-preview'
import { computed } from '#imports'
import { parseMarkdownPreview } from '../../utils/markdown-preview'

interface Props {
  markdown: string
}

const props = defineProps<Props>()
const blocks = computed(() => parseMarkdownPreview(props.markdown))

function tokenKey(token: MarkdownInlineToken, index: number): string {
  return `${token.kind}-${index}-${token.text}`
}
</script>

<template>
  <div class="markdown-article">
    <template v-for="(block, blockIndex) in blocks" :key="`${block.kind}-${blockIndex}`">
      <h2 v-if="block.kind === 'heading' && block.level <= 2" style="margin: 28px 0 12px; color: #171717; font-size: 22px; line-height: 1.5;">
        <template v-for="(token, tokenIndex) in block.tokens" :key="tokenKey(token, tokenIndex)">
          <strong v-if="token.kind === 'strong'">{{ token.text }}</strong>
          <code v-else-if="token.kind === 'code'">{{ token.text }}</code>
          <a v-else-if="token.kind === 'link'" :href="token.href">{{ token.text }}</a>
          <template v-else>
            {{ token.text }}
          </template>
        </template>
      </h2>
      <h3 v-else-if="block.kind === 'heading'" style="margin: 22px 0 10px; color: #222; font-size: 18px; line-height: 1.5;">
        <template v-for="(token, tokenIndex) in block.tokens" :key="tokenKey(token, tokenIndex)">
          <strong v-if="token.kind === 'strong'">{{ token.text }}</strong>
          <code v-else-if="token.kind === 'code'">{{ token.text }}</code>
          <a v-else-if="token.kind === 'link'" :href="token.href">{{ token.text }}</a>
          <template v-else>
            {{ token.text }}
          </template>
        </template>
      </h3>
      <p v-else-if="block.kind === 'paragraph'" style="margin: 14px 0; color: #333; font-size: 16px; line-height: 1.85; letter-spacing: 0.02em;">
        <template v-for="(token, tokenIndex) in block.tokens" :key="tokenKey(token, tokenIndex)">
          <strong v-if="token.kind === 'strong'">{{ token.text }}</strong>
          <code v-else-if="token.kind === 'code'" style="padding: 2px 5px; border-radius: 3px; background: #f3f4f5;">{{ token.text }}</code>
          <a v-else-if="token.kind === 'link'" :href="token.href" style="color: #576b95; text-decoration: none;">{{ token.text }}</a>
          <template v-else>
            {{ token.text }}
          </template>
        </template>
      </p>
      <blockquote v-else-if="block.kind === 'blockquote'" style="margin: 18px 0; padding: 10px 16px; border-left: 3px solid #07c160; color: #666; background: #f7f7f7; line-height: 1.8;">
        <template v-for="(token, tokenIndex) in block.tokens" :key="tokenKey(token, tokenIndex)">
          <strong v-if="token.kind === 'strong'">{{ token.text }}</strong>
          <code v-else-if="token.kind === 'code'">{{ token.text }}</code>
          <a v-else-if="token.kind === 'link'" :href="token.href">{{ token.text }}</a>
          <template v-else>
            {{ token.text }}
          </template>
        </template>
      </blockquote>
      <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.kind === 'list'" style="margin: 14px 0; padding-left: 28px; color: #333; font-size: 16px; line-height: 1.85;">
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
          <template v-for="(token, tokenIndex) in item" :key="tokenKey(token, tokenIndex)">
            <strong v-if="token.kind === 'strong'">{{ token.text }}</strong>
            <code v-else-if="token.kind === 'code'">{{ token.text }}</code>
            <a v-else-if="token.kind === 'link'" :href="token.href">{{ token.text }}</a>
            <template v-else>
              {{ token.text }}
            </template>
          </template>
        </li>
      </component>
      <pre v-else-if="block.kind === 'code'" style="margin: 18px 0; overflow-x: auto; padding: 14px 16px; border-radius: 6px; color: #e8e8e8; background: #202124; font-size: 13px; line-height: 1.65;"><code>{{ block.code }}</code></pre>
      <figure v-else-if="block.kind === 'image'" style="margin: 20px 0; text-align: center;">
        <img :src="block.src" :alt="block.alt" style="display: block; width: 100%; height: auto; margin: 0 auto;">
        <figcaption v-if="block.caption" style="margin-top: 8px; color: #888; font-size: 13px; line-height: 1.6;">
          {{ block.caption }}
        </figcaption>
      </figure>
      <hr v-else style="margin: 24px auto; border: 0; border-top: 1px solid #e7e7e7;">
    </template>
  </div>
</template>

<style scoped>
.markdown-article {
  color: #333;
}

.markdown-article :deep(a) {
  overflow-wrap: anywhere;
}
</style>
