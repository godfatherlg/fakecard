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
export const WHATS_NEW_VERSION = '1.0.110';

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
        en: 'The review finish page now has a deck selector: switch to All decks or another deck to rebuild the queue and keep reviewing immediately; an empty deck stays on the finish page so you can switch again.',
        zh: '复习完成页新增牌组选择器：可切换到全部牌组或其他牌组并立即重建队列继续复习；切到空牌组时仍停留在完成页，可以继续换其他牌组。',
    },
    {
        en: 'The answering capsule is now capped at twice its one-pass budget (with no extra setting), and both answering and memory clocks stop their internal count at the same freeze point, so recorded times and rating hints can no longer grow without limit.',
        zh: '作答胶囊固定以 2 倍一遍预算封顶（不增加设置），作答与记忆计时在同一个冻结点停止内部累计，记录的作答时间和评分提示不会再无限增长。',
    },
    {
        en: 'List continuation lines now use Obsidian native indentation only, removing the extra custom guide line and the extra cloze indentation inside lists; plain text outside lists keeps its indentation guides, with fixes for tab stops and empty list markers.',
        zh: '列表项内的续行完全交给 Obsidian 原生渲染，不再叠加自定义缩进竖线，填空卡列表内也不再追加多余缩进；列表外的普通缩进仍保留缩进线，并修正 Tab 列宽和空列表标记识别。',
    },
    {
        en: 'In Chinese UI the built-in default deck is displayed as “默认” everywhere (storage stays on the internal default key), and search also accepts deck:默认.',
        zh: '中文界面中内置默认牌组在各处统一显示为“默认”（内部存储键保持 default 不变），搜索也支持 deck:默认。',
    },
    {
        en: 'AI-created cards now recover their source note: the importer accepts sourcePath/sourceText, exported source objects, aliases and wikilinks, and searches vault notes by card content when the path is missing. Open reading views refresh their 📇 source badges automatically after importing, and matching tolerates paraphrased Q&A, punctuation, Chinese numbering and multi-line excerpts.',
        zh: 'AI 建卡现在会尽量补全来源：支持 sourcePath/sourceText、导出的 source 对象、常见别名和 wikilink，缺少路径时会按卡片内容/原文摘录在库中匹配来源笔记；导入后来源笔记阅读视图会自动刷新 📇 标记，匹配也兼容改写后的问答、标点差异、中文序号和多行原文摘录。',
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
