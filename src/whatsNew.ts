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
export const WHATS_NEW_VERSION = '1.0.120';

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
        en: 'Image cards now have an OCR text page: copy the card ID and AI prompt, paste the OCR result with ==highlights==, save it as a permanent note, or convert it into a cloze / mind-map card that inherits the FSRS data and suspends the original image card.',
        zh: '图片卡新增 OCR 文本页：复制卡片 ID 与提示词给 AI，粘贴带 ==高亮== 的结果并保存为永久文件，或一键转成继承原 FSRS 数据的 Cloze / 导图卡并暂停原图片卡。',
    },
    {
        en: 'Mind-map links are clearer and crowded branches (>6 children) now render as a framed two-column group with a single connector from the parent; map node links are clickable.',
        zh: '导图连线更清晰，分支超过 6 个的节点改为带背景框的两列分组、父节点只连一条线；导图节点里的链接现在也能点击打开。',
    },
    {
        en: 'Similar-card settings are expanded (configurable red threshold, optional Q&A weighting, paused cards excluded), and cloze child cards from Q&A now keep the parent question.',
        zh: '相似卡片设置更完整（变红阈值可调、问答卡权重可选、暂停卡不参与），从问答卡建挖空子卡时也会带入原问题。',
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
