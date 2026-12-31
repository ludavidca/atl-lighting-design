<script setup lang="ts">
import type { Image } from '~~/shared/schema/content'
import { photoFolder } from '~~/shared/schema/photo-sizes'
import type { Shown } from '../logic/diff-words'
import { words, type Lang } from '../words'

const props = defineProps<{
  items: Shown[]
  lang: Lang
  urls: Record<string, string | undefined>
}>()

const url = (image: Image) => props.urls[photoFolder(image)]
</script>

<template>
  <ul class="change-details">
    <li v-for="(item, index) in items" :key="index">
      <span v-if="item.label" class="label">{{ item.label }}</span>
      <template v-if="item.kind === 'text'">
        <dl class="was-now">
          <dt>{{ words.textBefore[lang] }}</dt>
          <dd>
            <del>{{ item.before }}</del>
          </dd>
          <dt>{{ words.textNow[lang] }}</dt>
          <dd>
            <ins>{{ item.after }}</ins>
          </dd>
        </dl>
      </template>
      <template v-else-if="item.kind === 'photos'">
        <span v-if="item.added.length" class="verb">{{ words.thingsAdded[lang] }}</span>
        <div v-if="item.added.length" class="shots">
          <span v-for="photo in item.added" :key="photo.id" class="thumb">
            <img v-if="url(photo)" :src="url(photo)" alt="" />
            <EditorIcon v-else name="photo" />
          </span>
        </div>
        <span v-if="item.removed.length" class="verb">{{ words.thingsRemoved[lang] }}</span>
        <div v-if="item.removed.length" class="shots gone">
          <span v-for="photo in item.removed" :key="photo.id" class="thumb">
            <img v-if="url(photo)" :src="url(photo)" alt="" />
            <EditorIcon v-else name="photo" />
          </span>
        </div>
      </template>
      <div v-else-if="item.kind === 'photo'" class="shots">
        <span class="thumb">
          <img v-if="item.before && url(item.before)" :src="url(item.before)" alt="" />
          <span v-else-if="!item.before">{{ words.emptyText[lang] }}</span>
          <EditorIcon v-else name="photo" />
        </span>
        <EditorIcon name="right" />
        <span class="thumb">
          <img v-if="item.after && url(item.after)" :src="url(item.after)" alt="" />
          <span v-else-if="!item.after">{{ words.emptyText[lang] }}</span>
          <EditorIcon v-else name="photo" />
        </span>
      </div>
      <template v-else>
        <span class="note-text">{{ item.text }}</span>
        <div v-if="item.photos.length" class="shots">
          <span v-for="photo in item.photos" :key="photo.id" class="thumb">
            <img v-if="url(photo)" :src="url(photo)" alt="" />
            <EditorIcon v-else name="photo" />
          </span>
        </div>
      </template>
    </li>
  </ul>
</template>
