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
export const WHATS_NEW_VERSION = '1.0.90';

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
        en: 'Temporary Markdown now also covers independent cloze cards and mind-map outlines. Done or Back to panel commits; closing the split with its X discards the draft, and existing cards keep their text, deck, and tags.',
        zh: '临时 Markdown 现在也用于独立填空卡和思维导图大纲。点“完成”或“返回面板”才提交；直接点叉会放弃修改，已有卡的文本、牌组和标签保持原样。',
    },
    {
        en: 'Independent cloze opens in Markdown first and then enters the usual card preview. A mind-map outline closes the panel while editing and returns with c1/c2 groups synced.',
        zh: '独立填空先在 Markdown 里编辑，完成后进入原来的批量预览；思维导图编辑大纲时会暂时收起面板，完成后带着同步好的 c1/c2 分组返回。',
    },
    {
        en: 'Group shortcuts are now Ctrl+Alt+1..9 in the temporary editor, cloze panel, and image masks. Plain Alt+digit no longer changes groups.',
        zh: '临时编辑器、填空面板和图片遮罩的分组快捷键统一改为 Ctrl+Alt+1..9；单独按 Alt+数字不再改组。',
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
