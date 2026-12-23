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
export const WHATS_NEW_VERSION = '1.0.114';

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
        en: 'List folding only toggles from each item\'s first line, and both ordered and unordered list items now draw a continuous indentation guide along their body (hidden while collapsed).',
        zh: '列表折叠只在列表项首行触发，点击下方缩进内容不再误折叠；有序和无序列表项都会在首行之后绘制连续缩进线（折叠时隐藏）。',
    },
    {
        en: 'Daily boosts from "Add new cards" and "Add reviews" are saved for the current study day, so they survive a plugin reload or Obsidian restart and expire at the next study-day rollover.',
        zh: '完成页「加新卡」「加复习」的额度会按学习日保存，重载插件或重启 Obsidian 后当天仍然有效，并在下一个学习日刷新时自动清空。',
    },
    {
        en: 'Revealing a long multi-group cloze card now scrolls to the asked group\'s answer and keeps it centred or in view instead of jumping back to the top.',
        zh: '长的多组挖空卡点击显示答案后，会自动定位当前组答案到视野中央或保持可见，不再跳回卡片顶部。',
    },
    {
        en: 'Revealing an image occlusion card now brings the asked mask group into view after the image and saved zoom are ready, without moving when the whole picture is already visible.',
        zh: '图片蒙版卡点击显示答案后，会在图片和已保存缩放就绪后定位当前组蒙版到视野中央或保持可见；整图已可见时不滚动。',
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
