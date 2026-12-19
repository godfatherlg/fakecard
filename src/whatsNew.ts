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
export const WHATS_NEW_VERSION = '1.0.109';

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
        en: 'The temporary Markdown editor now returns to the page it was opened from: editing card text, recall-path/differentiation notes or child-card drafts from review returns to the review page after Done, Back to panel or closing the scratch tab, even when other notes are open.',
        zh: '临时 Markdown 编辑器现在会回到打开它的来源页面：从复习页编辑卡片文本、路径点/鉴别点或创建副卡后，点击完成、回到面板或关闭临时标签都会回到复习页，即使还开着其他笔记也不会跳走。',
    },
    {
        en: 'Nested list continuations no longer draw a second indentation guide line. Indentation is measured from the list item content column, so deeply indented lines inside a nested ordered list align with the item text and keep only the native guide.',
        zh: '修复嵌套列表续行多出一条缩进竖线的问题：续行缩进改为按所在列表项的内容起始列计算，嵌套有序列表下的深缩进行会与列表内容对齐，只保留一条原生竖线。',
    },
    {
        en: 'Mind-map cards now centre the actual cloze/answer text instead of the whole node, and keep your zoom and pan when revealing the answer. Each card also remembers its own adjusted layout for the next review; double-click the map to reset and clear that saved layout.',
        zh: '思维导图卡现在按实际挖空/答案文本居中；放大或平移后揭示答案会保持当前缩放和位置。每张导图卡还会记住自己调整后的布局，下次复习直接恢复；双击画布可恢复默认居中并清除已保存布局。',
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
