<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';

const links = ref([]);
const isLoadingList = ref(true);
const isSubmitting = ref(false);
const deletingSlug = ref(null);

const slugInput = ref('');
const urlInput = ref('');
const editingSlug = ref(null);
const searchQuery = ref('');
const copiedSlug = ref(null);
const toast = ref(null);

const urlFieldRef = ref(null);
const isDark = ref(false);

let toastTimeoutId = null;
let copyTimeoutId = null;

function applyTheme(dark) {
  isDark.value = dark;
  document.documentElement.classList.toggle('dark', dark);
}

function toggleTheme() {
  const next = !isDark.value;
  applyTheme(next);
  localStorage.setItem('rparana-theme', next ? 'dark' : 'light');
}

function showToast(message, type = 'success') {
  toast.value = { message, type };
  if (toastTimeoutId) clearTimeout(toastTimeoutId);
  toastTimeoutId = setTimeout(() => {
    toast.value = null;
  }, 4000);
}

const totalClicks = computed(() =>
  links.value.reduce((sum, item) => sum + (item.clicks ?? 0), 0)
);

const filteredLinks = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return links.value;
  return links.value.filter(
    (item) =>
      item.slug.toLowerCase().includes(q) ||
      item.url.toLowerCase().includes(q)
  );
});

async function fetchLinks() {
  isLoadingList.value = true;
  try {
    const res = await fetch('/api/links');
    if (!res.ok) {
      throw new Error('Falha ao carregar links.');
    }
    links.value = await res.json();
  } catch (err) {
    showToast(err.message || 'Erro ao carregar links.', 'error');
  } finally {
    isLoadingList.value = false;
  }
}

async function handleSubmit() {
  if (isSubmitting.value) return;
  isSubmitting.value = true;

  try {
    const res = await fetch('/api/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slug: slugInput.value,
        url: urlInput.value,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao salvar link.');
    }

    const wasEditing = editingSlug.value !== null;
    resetForm();
    await fetchLinks();
    showToast(
      wasEditing
        ? `Link "${data.slug}" atualizado com sucesso.`
        : `Link "${data.slug}" criado com sucesso.`
    );
  } catch (err) {
    showToast(err.message || 'Erro inesperado ao salvar.', 'error');
  } finally {
    isSubmitting.value = false;
  }
}

function startEdit(item) {
  editingSlug.value = item.slug;
  slugInput.value = item.slug;
  urlInput.value = item.url;
  nextTick(() => {
    urlFieldRef.value?.focus();
    urlFieldRef.value?.select();
  });
}

function resetForm() {
  editingSlug.value = null;
  slugInput.value = '';
  urlInput.value = '';
}

async function copyShortUrl(slug) {
  const fullUrl = `https://rparana.me/${slug}`;
  try {
    await navigator.clipboard.writeText(fullUrl);
    copiedSlug.value = slug;
    if (copyTimeoutId) clearTimeout(copyTimeoutId);
    copyTimeoutId = setTimeout(() => {
      copiedSlug.value = null;
    }, 2000);
  } catch {
    showToast('Não foi possível copiar para a área de transferência.', 'error');
  }
}

async function handleDelete(slug) {
  if (!window.confirm(`Excluir o redirecionamento "rparana.me/${slug}"?`)) {
    return;
  }

  deletingSlug.value = slug;
  try {
    const res = await fetch(`/api/links?slug=${encodeURIComponent(slug)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao excluir link.');
    }
    if (editingSlug.value === slug) {
      resetForm();
    }
    links.value = links.value.filter((item) => item.slug !== slug);
    showToast(`Link "${slug}" excluído.`);
  } catch (err) {
    showToast(err.message || 'Erro ao excluir link.', 'error');
  } finally {
    deletingSlug.value = null;
  }
}

onMounted(() => {
  const savedTheme = localStorage.getItem('rparana-theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    applyTheme(savedTheme === 'dark');
  } else {
    applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  fetchLinks();
});
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
    <div class="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <!-- Header -->
      <header class="mb-8 flex items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <div class="flex items-center gap-2.5">
            <h1 class="text-xl font-semibold tracking-tight sm:text-2xl">
              rparana.me
            </h1>
            <span class="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {{ links.length }} {{ links.length === 1 ? 'link' : 'links' }}
            </span>
            <span class="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              {{ totalClicks }} {{ totalClicks === 1 ? 'clique' : 'cliques' }}
            </span>
          </div>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Gerenciador de redirecionamentos pessoais na Edge
          </p>
        </div>

        <button
          type="button"
          @click="toggleTheme"
          :aria-label="isDark ? 'Ativar modo claro' : 'Ativar modo escuro'"
          class="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span>{{ isDark ? 'Claro' : 'Escuro' }}</span>
        </button>
      </header>

      <!-- Toast Feedback -->
      <div
        v-if="toast"
        role="status"
        class="mb-6 flex items-center justify-between rounded-lg border px-4 py-3 text-sm font-medium"
        :class="
          toast.type === 'error'
            ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-300'
            : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300'
        "
      >
        <span>{{ toast.message }}</span>
        <button
          type="button"
          @click="toast = null"
          class="ml-4 text-xs opacity-70 hover:opacity-100"
        >
          Fechar
        </button>
      </div>

      <!-- Create / Edit Form -->
      <section class="mb-8 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-base font-semibold">
            {{ editingSlug ? `Editando "${editingSlug}"` : 'Novo redirecionamento' }}
          </h2>
          <button
            v-if="editingSlug"
            type="button"
            @click="resetForm"
            class="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Cancelar edição
          </button>
        </div>

        <form @submit.prevent="handleSubmit" class="grid gap-4 sm:grid-cols-12">
          <div class="sm:col-span-5">
            <label for="slug" class="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Slug
            </label>
            <div class="flex overflow-hidden rounded-lg border border-slate-300 bg-slate-50 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950">
              <span class="flex items-center border-r border-slate-200 px-3 text-sm text-slate-500 select-none dark:border-slate-800 dark:text-slate-400">
                rparana.me/
              </span>
              <input
                id="slug"
                v-model="slugInput"
                type="text"
                required
                placeholder="github"
                autocomplete="off"
                autocapitalize="none"
                spellcheck="false"
                class="w-full bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div class="sm:col-span-5">
            <label for="url" class="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              URL de Destino
            </label>
            <input
              id="url"
              ref="urlFieldRef"
              v-model="urlInput"
              type="url"
              required
              placeholder="https://github.com/rparana"
              class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div class="flex items-end sm:col-span-2">
            <button
              type="submit"
              :disabled="isSubmitting"
              class="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ isSubmitting ? 'Salvando...' : editingSlug ? 'Atualizar' : 'Salvar' }}
            </button>
          </div>
        </form>
      </section>

      <!-- Links List & Search -->
      <section class="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div class="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <h2 class="text-base font-semibold">Links ativos</h2>
          <div class="w-full sm:w-72">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Buscar por slug ou URL..."
              class="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        <div v-if="isLoadingList" class="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Carregando links...
        </div>

        <div
          v-else-if="filteredLinks.length === 0"
          class="p-8 text-center text-sm text-slate-500 dark:text-slate-400"
        >
          {{
            searchQuery
              ? 'Nenhum link encontrado para a busca.'
              : 'Nenhum redirecionamento cadastrado ainda.'
          }}
        </div>

        <ul v-else class="divide-y divide-slate-200 dark:divide-slate-800">
          <li
            v-for="item in filteredLinks"
            :key="item.slug"
            class="flex flex-col gap-3 p-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <a
                  :href="`https://rparana.me/${item.slug}`"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="font-mono text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  /{{ item.slug }}
                </a>
                <span class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {{ item.clicks ?? 0 }} {{ (item.clicks ?? 0) === 1 ? 'clique' : 'cliques' }}
                </span>
              </div>
              <p
                class="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400"
                :title="item.url"
              >
                {{ item.url }}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-2">
              <button
                type="button"
                @click="copyShortUrl(item.slug)"
                class="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {{ copiedSlug === item.slug ? 'Copiado!' : 'Copiar' }}
              </button>
              <button
                type="button"
                @click="startEdit(item)"
                class="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Editar
              </button>
              <button
                type="button"
                :disabled="deletingSlug === item.slug"
                @click="handleDelete(item.slug)"
                class="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/50"
              >
                {{ deletingSlug === item.slug ? 'Excluindo...' : 'Excluir' }}
              </button>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
