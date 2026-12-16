import { App, Modal, Setting } from 'obsidian';
import { isChinese, t } from './i18n';

/**
 * What changed in the release the user just updated to.
 *
 * The notes live IN the plugin rather than being fetched from GitHub: no
 * network request is needed and it works offline. Only the CURRENT release is
 * listed - the dialog is shown once, right after an update, so notes for older
 * versions would never be read.
 *
 * Update WHATS_NEW_VERSION and WHATS_NEW together when cutting a release; the
 * text mirrors RELEASE_NOTES.md.
 */
export const WHATS_NEW_VERSION = '1.0.96';

/**
 * English and Chinese side by side in one entry, so a translation cannot be
 * forgotten when a line is added.
 */
interface WhatsNewEntry {
    en: string;
    zh: string;
}

const WHATS_NEW: WhatsNewEntry[] = [
    {
        en: 'Decks are now managed in one place: open Manage decks from Settings → Decks, a card panel, the editor toolbar or Browse to create a new deck or rename an existing one. Renaming updates every card in that deck, the default deck, per-deck daily limits, saved filters and exam plans, and rejects empty or duplicate names.',
        zh: '牌组现在集中在一个「管理牌组」弹窗中管理：可从设置 → 牌组、卡片面板、编辑器工具栏或浏览视图打开，用来新建或重命名牌组。重命名会同步更新该牌组下的卡片、默认牌组、按牌组每日上限、保存的筛选条件和考试计划，并拦截空名称或重名。',
    },
    {
        en: 'Moving cards is easier: change the Deck directly in Browse preview, use Move to… for the selected card or checked cards, or pick a target deck from the card menu. Moving shows a confirmation notice and refreshes the status bar.',
        zh: '移动卡片更直接：可在浏览视图预览里直接修改「牌组」，用「移动到…」移动单张或勾选的多张卡片，或从卡片菜单选择目标牌组；移动后会提示并刷新状态栏。',
    },
    {
        en: 'Deck dropdowns no longer let long deck names cover the chevron: labels truncate inside a consistent width, the arrow keeps its own space, and narrow rows wrap instead of squeezing the selector.',
        zh: '牌组下拉框不再让长牌组名遮挡箭头：名称在统一宽度内截断，箭头保留独立空间，较窄的布局会自动换行而不是挤压下拉框。',
    },
    {
        en: 'Renaming a deck now keeps today\'s reviewed count aligned with the new name, even for reviews already recorded under the old deck name.',
        zh: '牌组重命名后，今日已复习数量会跟随新名称统计，之前按旧牌组名记录的复习也会计入新牌组。',
    },
];

export class WhatsNewModal extends Modal {
    constructor(app: App, private readonly version: string) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('fakecard-whats-new');
        contentEl.createEl('h2', { text: `${t('whatsNew.title')} · ${this.version}` });

        const chinese = isChinese();
        const list = contentEl.createEl('ul');
        list.addClass('fakecard-whats-new-list');
        for (const entry of WHATS_NEW) {
            list.createEl('li', { text: chinese ? entry.zh : entry.en });
        }

        new Setting(contentEl)
            .addButton((button) => button
                .setButtonText(t('whatsNew.notes'))
                .onClick(() => {
                    window.open(
                        `https://github.com/godfatherlg/fakecard/releases/tag/${this.version}`,
                        '_blank',
                    );
                }))
            .addButton((button) => button
                .setButtonText(t('whatsNew.close'))
                .setCta()
                .onClick(() => this.close()));
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
