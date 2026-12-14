<script setup lang="ts">
import type { Contact, Site, Text } from '~~/shared/schema/content'
import { moveItem, removeAt } from '../../logic/lists'
import { addOffice, readPage, updatePage, type Office } from '../../logic/pages'
import { fieldProblems, problemFor } from '../../logic/publishing'
import { usePhotoTools } from '../../services/crop'
import { useEditorPage } from '../../services/page'
import { words, type WordKey } from '../../words'

definePageMeta({ i18n: false, layout: false })

type Side = 'en' | 'cn'

const { editor, frame, signInStep, onFrame, onSignIn } = useEditorPage('contact')
const photos = usePhotoTools(editor)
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
const one = (file: keyof typeof found, field: string) =>
  problemFor(found[file].value, field)?.[editor.lang.value]
const typed = (side: Side, value: string, text: Partial<Text> | undefined): Text => ({
  en: '',
  cn: '',
  ...text,
  [side]: value,
})
const inputValue = (event: Event) => (event.target as HTMLInputElement).value

function setContact(update: (page: Contact) => Contact) {
  editor.edit((draft) => updatePage(draft, 'pages/contact.json', update))
}
function setSite(update: (page: Site) => Site) {
  editor.edit((draft) => updatePage(draft, 'pages/site.json', update))
}
function setOffice(id: string, update: (office: Office) => Office) {
  editor.edit((draft) =>
    updatePage(draft, 'offices.json', (list) =>
      list.map((office) => (office.id === id ? update(office) : office)),
    ),
  )
}
function setCareers(field: 'email' | 'phone', value: string) {
  setContact((page) => {
    const { [field]: _old, ...careers } = page.careers
    return { ...page, careers: value.trim() ? { ...careers, [field]: value.trim() } : careers }
  })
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

      <section id="c-offices" class="sec">
        <header>
          <h2>{{ w('offices') }}</h2>
        </header>
        <BilingualField
          id="page-heading"
          :label="words.pageHeading"
          :value="contact.heading"
          :lang="frame.lang"
          :problems="sides('contact', 'heading')"
          @update="
            (side: Side, value: string) =>
              setContact((page) => ({ ...page, heading: typed(side, value, page.heading) }))
          "
        />
        <ListEditor
          :items="offices"
          :item-key="(office) => office.id"
          :lang="frame.lang"
          @move="
            (from, to) =>
              editor.edit((draft) =>
                updatePage(draft, 'offices.json', (list) => moveItem(list, from, to)),
              )
          "
          @remove="
            (index) =>
              editor.edit((draft) =>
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
                  setOffice(office.id, (item) => ({ ...item, name: typed(side, value, item.name) }))
              "
            />
            <div class="pair">
              <div class="field">
                <label :for="`office-${office.id}-email`">{{ w('email') }}</label>
                <input
                  :id="`office-${office.id}-email`"
                  class="input"
                  type="email"
                  :value="office.email"
                  :aria-invalid="one('offices', `${index}.email`) ? 'true' : undefined"
                  @input="
                    (event) =>
                      setOffice(office.id, (item) => ({ ...item, email: inputValue(event).trim() }))
                  "
                />
                <p v-if="one('offices', `${index}.email`)" class="note bad">
                  <EditorIcon name="alert" /><span
                    >{{ w('email') }}{{ w('colon') }}{{ one('offices', `${index}.email`) }}</span
                  >
                </p>
              </div>
              <div class="field">
                <label :for="`office-${office.id}-phone`">{{ w('telephone') }}</label>
                <input
                  :id="`office-${office.id}-phone`"
                  class="input"
                  type="tel"
                  :value="office.phone"
                  @input="
                    (event) =>
                      setOffice(office.id, (item) => ({ ...item, phone: inputValue(event) }))
                  "
                />
              </div>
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
                    address: typed(side, value, item.address),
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
              :job="photos.job(`office:${office.id}`)"
              :lang="frame.lang"
              removable
              @add="(files) => photos.add(`office:${office.id}`, files)"
              @crop="photos.cropping.value = office.photo"
              @remove="setOffice(office.id, ({ photo: _gone, ...item }) => item)"
              @dismiss="editor.removeJob(photos.job(`office:${office.id}`)?.key ?? '')"
            />
          </template>
        </ListEditor>
        <p>
          <button
            class="btn quiet"
            type="button"
            @click="editor.edit((draft) => updatePage(draft, 'offices.json', addOffice))"
          >
            <EditorIcon name="plus" />{{ w('addOffice') }}
          </button>
        </p>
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
                careers: { ...page.careers, body: typed(side, value, page.careers.body) },
              }))
          "
        />
        <div class="pair">
          <div class="field">
            <label for="careers-email">{{ w('careersEmail') }}</label>
            <input
              id="careers-email"
              class="input"
              type="email"
              :value="contact.careers.email ?? ''"
              @input="setCareers('email', inputValue($event))"
            />
            <p v-if="one('contact', 'careers.email')" class="note bad">
              <EditorIcon name="alert" /><span
                >{{ w('careersEmail') }}{{ w('colon') }}{{ one('contact', 'careers.email') }}</span
              >
            </p>
          </div>
          <div class="field">
            <label for="careers-phone">{{ w('careersPhone') }}</label>
            <input
              id="careers-phone"
              class="input"
              type="tel"
              :value="contact.careers.phone ?? ''"
              @input="setCareers('phone', inputValue($event))"
            />
          </div>
        </div>
        <SinglePhoto
          :label="w('photo')"
          :photo="contact.careers.photo"
          :url="photos.url(contact.careers.photo)"
          :job="photos.job('careers:')"
          :lang="frame.lang"
          removable
          @add="(files) => photos.add('careers:', files)"
          @crop="photos.cropping.value = contact.careers.photo"
          @remove="
            setContact((page) => {
              const { photo: _gone, ...careers } = page.careers
              return { ...page, careers }
            })
          "
          @dismiss="editor.removeJob(photos.job('careers:')?.key ?? '')"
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
              setSite((page) => ({ ...page, tabTitle: typed(side, value, page.tabTitle) }))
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
              setSite((page) => ({ ...page, footer: typed(side, value, page.footer) }))
          "
        />
      </section>
    </main>
    <CropDialog
      v-if="photos.cropping.value"
      :photo="photos.cropping.value"
      :original="photos.original(photos.cropping.value)"
      :edited="photos.edited(photos.cropping.value)"
      :lang="frame.lang"
      :saving="photos.saving.value"
      :problem="photos.problem.value"
      @save="photos.save"
      @close="photos.cropping.value = undefined"
    />
  </EditorFrame>
</template>
