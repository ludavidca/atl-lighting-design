<script setup lang="ts">
import type { Contact, Site } from '~~/shared/schema/content'
import { moveItem, removeAt } from '../../logic/lists'
import { addOffice, readPage, setCareers, updatePage, type Office } from '../../logic/pages'
import { fieldProblems, problemFor } from '../../logic/publishing'
import { typed, type Side } from '../../logic/text'
import { usePhotoTools } from '../../services/crop'
import { focusNewest, useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('contact')
const photos = usePhotoTools(editor)
const { cropDialog } = photos
const w = (key: WordKey) => words[key][editor.lang.value]

const contact = computed(
  () => editor.draft.value && readPage(editor.draft.value, 'pages/contact.json'),
)
const site = computed(() => editor.draft.value && readPage(editor.draft.value, 'pages/site.json'))
const offices = computed(
  () => (editor.draft.value && readPage(editor.draft.value, 'offices.json')) ?? [],
)

const problemsIn = (file: string) => computed(() => fieldProblems(editor.found.value, file))
const found = {
  contact: problemsIn('pages/contact.json'),
  site: problemsIn('pages/site.json'),
  offices: problemsIn('offices.json'),
}
const sides = (file: keyof typeof found, field: string) => ({
  en: problemFor(found[file].value, `${field}.en`),
  cn: problemFor(found[file].value, `${field}.cn`),
})
function setContact(update: (page: Contact) => Contact, run = editor.edit) {
  run((draft) => updatePage(draft, 'pages/contact.json', update))
}
function setSite(update: (page: Site) => Site) {
  editor.edit((draft) => updatePage(draft, 'pages/site.json', update))
}
function setOffice(id: string, update: (office: Office) => Office, run = editor.edit) {
  run((draft) =>
    updatePage(draft, 'offices.json', (list) =>
      list.map((office) => (office.id === id ? update(office) : office)),
    ),
  )
}
function newOffice() {
  editor.edit((draft) => updatePage(draft, 'offices.json', addOffice))
  void focusNewest('c-offices')
}
</script>

<template>
  <EditorFrame v-bind="frame" v-on="onFrame">
    <template #outside>
      <SignInPanel :step="signInStep" :lang="frame.lang" v-on="onSignIn" />
    </template>
    <main v-if="contact && site" class="narrow">
      <div class="head">
        <div>
          <h1>{{ w('contact') }}</h1>
          <p class="lede">{{ w('contactHelp') }}</p>
        </div>
      </div>
      <JumpBar
        :label="w('onThisPage')"
        :sections="[
          { id: 'c-offices', label: w('offices') },
          { id: 'c-careers', label: w('careers') },
          { id: 'c-site', label: w('siteText') },
        ]"
      />

      <section id="c-offices" class="sec">
        <header>
          <h2>{{ w('offices') }}</h2>
          <button class="btn quiet" type="button" @click="newOffice">
            <EditorIcon name="plus" />{{ w('addOffice') }}
          </button>
        </header>
        <BilingualField
          id="page-heading"
          :label="words.pageHeading"
          :value="contact.heading"
          :lang="frame.lang"
          :problems="sides('contact', 'heading')"
          @update="
            (side: Side, value: string) =>
              setContact((page) => ({ ...page, heading: typed(page.heading, side, value) }))
          "
        />
        <ListEditor
          :items="offices"
          :lang="frame.lang"
          @move="
            (from, to) =>
              editor.edit((draft) =>
                updatePage(draft, 'offices.json', (list) => moveItem(list, from, to)),
              )
          "
          @remove="
            (index) =>
              editor.remove((draft) =>
                updatePage(draft, 'offices.json', (list) => removeAt(list, index)),
              )
          "
        >
          <template #default="{ item: office, index }">
            <BilingualField
              :id="`office-${office.id}-name`"
              :label="words.officeName"
              :value="office.name"
              :lang="frame.lang"
              :problems="sides('offices', `${index}.name`)"
              @update="
                (side: Side, value: string) =>
                  setOffice(office.id, (item) => ({ ...item, name: typed(item.name, side, value) }))
              "
            />
            <div class="pair">
              <PlainField
                :id="`office-${office.id}-email`"
                :label="w('email')"
                type="email"
                :value="office.email"
                :problem="problemFor(found.offices.value, `${index}.email`)"
                :lang="frame.lang"
                @update="(email) => setOffice(office.id, (item) => ({ ...item, email }))"
              />
              <PlainField
                :id="`office-${office.id}-phone`"
                :label="w('telephone')"
                type="tel"
                :value="office.phone"
                :problem="problemFor(found.offices.value, `${index}.phone`)"
                :lang="frame.lang"
                @update="(phone) => setOffice(office.id, (item) => ({ ...item, phone }))"
              />
            </div>
            <BilingualField
              :id="`office-${office.id}-address`"
              :label="words.address"
              :value="office.address"
              :lang="frame.lang"
              :rows="3"
              :problems="sides('offices', `${index}.address`)"
              @update="
                (side: Side, value: string) =>
                  setOffice(office.id, (item) => ({
                    ...item,
                    address: typed(item.address, side, value),
                  }))
              "
            />
            <div class="field">
              <span class="lab">{{ w('mapApp') }}</span>
              <div class="seg">
                <button
                  v-for="map in ['amap', 'google'] as const"
                  :key="map"
                  type="button"
                  :aria-pressed="office.map === map"
                  @click="setOffice(office.id, (item) => ({ ...item, map }))"
                >
                  {{ w(map === 'amap' ? 'mapAmap' : 'mapGoogle') }}
                </button>
              </div>
            </div>
            <SinglePhoto
              :label="w('photo')"
              :photo="office.photo"
              :url="photos.url(office.photo)"
              v-bind="photos.uploads(`office:${office.id}`)"
              :lang="frame.lang"
              removable
              @add="(files) => editor.replaceFile(`office:${office.id}`, files)"
              @crop="photos.crop(office.photo)"
              @remove="setOffice(office.id, ({ photo: _gone, ...item }) => item, editor.remove)"
              v-on="photos.onUploads"
            />
          </template>
        </ListEditor>
      </section>

      <section id="c-careers" class="sec">
        <header>
          <h2>{{ w('careers') }}</h2>
        </header>
        <BilingualField
          id="careers-body"
          :label="words.careersText"
          :value="contact.careers.body"
          :lang="frame.lang"
          :rows="4"
          :problems="sides('contact', 'careers.body')"
          @update="
            (side: Side, value: string) =>
              setContact((page) => ({
                ...page,
                careers: { ...page.careers, body: typed(page.careers.body, side, value) },
              }))
          "
        />
        <div class="pair">
          <PlainField
            id="careers-email"
            :label="w('careersEmail')"
            type="email"
            :value="contact.careers.email"
            :problem="problemFor(found.contact.value, 'careers.email')"
            :lang="frame.lang"
            @update="(value) => setContact((page) => setCareers(page, 'email', value))"
          />
          <PlainField
            id="careers-phone"
            :label="w('careersPhone')"
            type="tel"
            :value="contact.careers.phone"
            :problem="problemFor(found.contact.value, 'careers.phone')"
            :lang="frame.lang"
            @update="(value) => setContact((page) => setCareers(page, 'phone', value))"
          />
        </div>
        <SinglePhoto
          :label="w('photo')"
          :photo="contact.careers.photo"
          :url="photos.url(contact.careers.photo)"
          v-bind="photos.uploads('careers:')"
          :lang="frame.lang"
          removable
          @add="(files) => editor.replaceFile('careers:', files)"
          @crop="photos.crop(contact.careers.photo)"
          @remove="
            setContact((page) => {
              const { photo: _gone, ...careers } = page.careers
              return { ...page, careers }
            }, editor.remove)
          "
          v-on="photos.onUploads"
        />
      </section>

      <section id="c-site" class="sec">
        <header>
          <h2>{{ w('siteText') }}</h2>
        </header>
        <BilingualField
          id="tab-title"
          :label="words.tabTitle"
          :value="site.tabTitle"
          :lang="frame.lang"
          :problems="sides('site', 'tabTitle')"
          @update="
            (side: Side, value: string) =>
              setSite((page) => ({ ...page, tabTitle: typed(page.tabTitle, side, value) }))
          "
        />
        <BilingualField
          id="footer"
          :label="words.footer"
          :value="site.footer"
          :lang="frame.lang"
          :problems="sides('site', 'footer')"
          @update="
            (side: Side, value: string) =>
              setSite((page) => ({ ...page, footer: typed(page.footer, side, value) }))
          "
        />
      </section>
    </main>
    <CropDialog v-if="cropDialog" v-bind="cropDialog" v-on="photos.onCrop" />
  </EditorFrame>
</template>
