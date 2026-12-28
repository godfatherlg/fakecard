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
export const WHATS_NEW_VERSION = '1.0.117';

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
        en: 'Browse search now offers "Type: reading card" (type:read), matches recall-path and differentiation notes, shows where a hit came from, and adds path: / diff: operators.',
        zh: '浏览搜索补齐「类型：阅读卡 type:read」，可搜路径点与鉴别点并标明命中来源，新增 path: / diff: 运算符。',
    },
    {
        en: 'Ctrl+wheel zoom now works on every picture (question, answer, reading card, recall path, differentiation note and previews), steps gradually, remembers its level, and keeps image-occlusion masks aligned.',
        zh: '所有图片都能 Ctrl+滚轮逐格缩放并记住倍率（问题面、答案面、阅读卡、路径点、鉴别点与预览），图片遮挡卡的蒙版也会同步放大。',
    },
    {
        en: 'The Defer button opens a menu: move back 1/2/3/5/10 cards or a custom count (default configurable, 1 by default), move to the end of today\'s queue, or reverse the remaining order.',
        zh: '「延后」按钮改为菜单：可选后移 1/2/3/5/10 张或自定义张数（默认 1 张可改）、移到今天队尾、颠倒今天剩余顺序。',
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
