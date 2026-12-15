/* eslint-disable react-hooks/exhaustive-deps */
import isEqual from 'deep-equal';
import React from 'react';
import PropTypes from 'prop-types';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogTitle from '@material-ui/core/DialogTitle';
// components
import DefaultArea from '../DefaultArea';
import SelectionArea from '../SelectionArea';
import InstructionsArea from '../InstructionsArea';
import EditVerseArea from '../EditVerseArea';
import CommentArea from '../CommentArea';
import './CheckArea.styles.css';
import { delay } from '../../ScripturePane/helpers/utils';
import * as selectionHelpers from '../helpers/selectionHelpers';
import { buildTranslateSelectionPrompt, getSelectionsText } from '../helpers/aiTranslateHelpers';
import { PLACEHOLDER_MARKER, splitOnPlaceholder } from '../helpers/placeholderHelpers';
import { getFontClassName, getTargetLanguageFontSize } from '../../common/fontUtils';
import TargetLanguageText from '../../common/TargetLanguageText';

// let counter = 0;

/**
 * Normalizes an LLM grouping value to an integer from 1 to 10, defaulting to 1 if invalid.
 * @param {number|string} value
 * @returns {number}
 */
function normalizeLlmGrouping(value) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(10, Math.max(1, number)) : 1;
}

/**
 * Normalizes an algorithm certain confidence value to a percentage from 0 to 100.
 * Returns undefined for empty or invalid values, so the consuming app's default is used.
 * @param {number|string} value
 * @returns {number|undefined}
 */
function normalizeAlgorithmCertainConfidence(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : undefined;
}

/**
 * Renders the check area for a verse: the selection/default area plus the mode-specific
 * area (edit, comment, select, or default instructions), and an optional suggestions panel
 * when `getSuggestions` is provided.
 * @param {object} props
 * @param {string} props.mode - current check mode ('edit', 'comment', 'select', or 'default')
 * @param {array} props.tags
 * @param {string} props.comment
 * @param {string} props.verseText
 * @param {function} props.translate
 * @param {object} props.contextId
 * @param {array} props.selections
 * @param {boolean} props.invalidated
 * @param {object} props.targetBible
 * @param {object} props.bookDetails
 * @param {array} props.newSelections
 * @param {string} props.alignedGLText
 * @param {function} props.handleComment
 * @param {object} props.toolsSettings
 * @param {boolean} props.isVerseChanged
 * @param {boolean} props.nothingToSelect
 * @param {function} props.openAlertDialog
 * @param {function} props.handleEditVerse
 * @param {function} props.setToolSettings
 * @param {number} props.maximumSelections
 * @param {function} props.handleTagsCheckbox
 * @param {function} props.validateSelections
 * @param {string} props.targetLanguageFont
 * @param {string} props.unfilteredVerseText
 * @param {function} props.checkIfVerseChanged
 * @param {function} props.checkIfCommentChanged
 * @param {object} props.targetLanguageDetails
 * @param {function} props.changeSelectionsInLocalState
 * @param {function} [props.getSuggestions] - if defined, called to fetch selection suggestions
 * @param {function} [props.saveSettingsForChecking] - if defined, saves suggestion and AI configuration
 * @param {function} [props.readSettingsForChecking] - if defined, reads saved suggestion and AI configuration
 * @param {function} [props.getModelsForChecking] - if defined, fetches available AI models for suggestions
 * @param {function} [props.getLocalServerStatus] - if defined, resolves to `{available, modelCount, modelSizes}`
 *   for the consuming app's local AI server
 * @param {function} [props.openDownloadModelsDialog] - if defined, opens the consuming app's dialog for
 *   downloading local AI models. It may return a promise that resolves when that dialog closes, after which
 *   the models are checked again and, if there are models now, AI suggestions are turned on (with a newly
 *   downloaded model when there is one) and the configure AI dialog is opened.
 * @param {function} [props.getAiResponse] - if defined, sends a generic prompt to the AI and resolves to
 *   `{response, error, model, elapsedStr}`; enables the Translate Selection button
 * @param {string} [props.gatewayLanguageCode] - gateway language code that selections are translated into
 * @param {number} [props.defaultAlgorithmCertainConfidence] - the consuming app's default algorithm certain
 *   confidence (0 to 100), shown in the configure AI dialog when no confidence has been set
 * @returns {JSX.Element}
 */
// text color for labels and inputs that are disabled
const DISABLED_TEXT_STYLE = { color: '#9e9e9e' };
const DISABLED_INPUT_STYLE = {
  ...DISABLED_TEXT_STYLE,
  backgroundColor: '#e0e0e0',
  cursor: 'not-allowed',
};
// titled box around the expert settings in the configure AI dialog
const EXPERT_SETTINGS_STYLE = {
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  minWidth: 0,
  margin: '30px 0 0',
  padding: '10px',
  border: '1px solid #ccc',
  borderRadius: '4px',
};

const SUGGESTIONS_BOX_STYLE = {
  flex: 1,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  minWidth: 0,
  margin: '10px 0',
  padding: '10px 16px',
  border: '1px solid #ccc',
  borderRadius: '4px',
  boxSizing: 'border-box',
  overflowWrap: 'anywhere',
  wordBreak: 'break-word',
  whiteSpace: 'normal',
};

const TITLE_STYLE = {
  fontWeight: 'bolder',
  fontSize: 'large',
};

// override bootstrap's full width, underlined legend so the title sits on the border
const BOX_LEGEND_STYLE = {
  width: 'auto',
  margin: 0,
  padding: '0 5px',
  border: 'none',
  fontSize: 'inherit',
  fontWeight: 'bold',
};

// AI settings used when they have never been saved, and by the reset-to-defaults button in the
// configure AI dialog (which keeps the URL and API token). Use local server is not here: its default
// is whether the local server is usable.
const AI_SETTINGS_DEFAULTS = {
  currentModel: '',
  llmQueryUrl: null,
  llmApiToken: '',
  llmMaximizeRequests: false,
  llmEnableThinking: false,
  llmUseAlignmentHistory: true,
  llmTemperature: 0.1,
  llmGrouping: 1,
};

/**
 * Formats a size in bytes as gigabytes using the localized 'suggestions.model_size' string, e.g. '4.7G'.
 * @param {number} bytes - size in bytes
 * @param {function} translate - locale string lookup
 * @returns {string} - '' when the size isn't known
 */
function formatSizeInG(bytes, translate) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '';
  }
  return translate('suggestions.model_size', { size: (bytes / (1024 ** 3)).toFixed(1) });
}

const CheckArea = ({
  mode,
  tags,
  comment,
  verseText,
  translate,
  contextId,
  selections,
  invalidated,
  targetBible,
  bookDetails,
  newSelections,
  alignedGLText,
  handleComment,
  toolsSettings,
  isVerseChanged,
  nothingToSelect,
  openAlertDialog,
  handleEditVerse,
  setToolSettings,
  maximumSelections,
  handleTagsCheckbox,
  validateSelections,
  targetLanguageFont,
  unfilteredVerseText,
  checkIfVerseChanged,
  checkIfCommentChanged,
  targetLanguageDetails,
  changeSelectionsInLocalState,
  getSuggestions, // if defined will call to get suggestions
  saveSettingsForChecking, // if defined will call save latest settings
  readSettingsForChecking, // if defined will get latest settings
  getModelsForChecking, // if defined will fetch available models
  getLocalServerStatus, // if defined will report whether the local AI server is usable
  openDownloadModelsDialog, // if defined will open the consuming app's download AI models dialog
  getAiResponse, // if defined will send a generic prompt to the AI and return the response text
  gatewayLanguageCode,
  defaultAlgorithmCertainConfidence, // consuming app's default, shown when no confidence is set
}) => {
  const targetLanguageFontClassName = getFontClassName(targetLanguageFont);
  const targetLanguageFontSize = getTargetLanguageFontSize(toolsSettings);
  const [bestSuggestions, setBestSuggestions] = React.useState(null);
  const [suggestionsEnabled, setSuggestionsEnabled] = React.useState(false);
  const [llmSuggestionsEnabled, setLlmSuggestionsEnabled] = React.useState(false);
  const [llmQueryUrl, setLlmQueryUrl] = React.useState('');
  // when true the consuming app uses its local AI server, so llmQueryUrl is not used
  const [llmUseLocalServer, setLlmUseLocalServer] = React.useState(false);
  // whether the consuming app's local AI server can be used (bundled, with at least one model)
  const [localServerAvailable, setLocalServerAvailable] = React.useState(false);
  // local AI server model sizes in bytes, by model id
  const [localModelSizes, setLocalModelSizes] = React.useState({});
  // model sizes in bytes, by model id, from the model data getModelsForChecking returns
  const [modelSizes, setModelSizes] = React.useState({});
  const [llmApiToken, setLlmApiToken] = React.useState('');
  const [llmMaximizeRequests, setLlmMaximizeRequests] = React.useState(false);
  // when true the AI is asked to reason before answering (slower)
  const [llmEnableThinking, setLlmEnableThinking] = React.useState(false);
  // when true the consuming app adds word alignments (of this and similar projects) to the history
  // suggestions are made from
  const [llmUseAlignmentHistory, setLlmUseAlignmentHistory] = React.useState(false);
  const [llmTemperature, setLlmTemperature] = React.useState(AI_SETTINGS_DEFAULTS.llmTemperature);
  const [llmGrouping, setLlmGrouping] = React.useState(1);
  // extra chat-completion request fields (e.g. { seed: 42 }); no UI - set by editing the settings file
  const [llmExtraParams, setLlmExtraParams] = React.useState(undefined);
  // confidence (0-100) at or above which an algorithm (previous selections) suggestion is treated as
  // certain; undefined uses the consuming app's default
  const [algorithmCertainConfidence, setAlgorithmCertainConfidence] = React.useState(undefined);
  const [suggestionsInit, setSuggestionsInit] = React.useState(false);
  const [availableModels, setAvailableModels] = React.useState(null);
  const [currentModel, setCurrentModel] = React.useState(null);
  const [suggestionsExpanded, setSuggestionsExpanded] = React.useState(true);
  const [aiDialogOpen, setAiDialogOpen] = React.useState(false);
  // true while asking whether to download AI models (the local AI server has none)
  const [downloadModelsPromptOpen, setDownloadModelsPromptOpen] = React.useState(false);
  const [draftLlmQueryUrl, setDraftLlmQueryUrl] = React.useState('');
  const [draftLlmUseLocalServer, setDraftLlmUseLocalServer] = React.useState(false);
  const [draftLlmApiToken, setDraftLlmApiToken] = React.useState('');
  const [draftLlmMaximizeRequests, setDraftLlmMaximizeRequests] = React.useState(false);
  const [draftLlmEnableThinking, setDraftLlmEnableThinking] = React.useState(false);
  const [draftLlmUseAlignmentHistory, setDraftLlmUseAlignmentHistory] = React.useState(false);
  const [draftLlmTemperature, setDraftLlmTemperature] = React.useState(AI_SETTINGS_DEFAULTS.llmTemperature);
  const [draftLlmGrouping, setDraftLlmGrouping] = React.useState(1);
  const [draftAlgorithmCertainConfidence, setDraftAlgorithmCertainConfidence] = React.useState('');
  const [draftCurrentModel, setDraftCurrentModel] = React.useState('');
  const [draftAvailableModels, setDraftAvailableModels] = React.useState(null);
  const [fetchingModels, setFetchingModels] = React.useState(false);
  const [fetching, setFetching] = React.useState(false);
  // Translate Selection dialog: null when closed, else { selectionText, translating, response, error, model, elapsedStr }
  const [translation, setTranslation] = React.useState(null);
  // id of the latest translation request, so a reply to an earlier (closed or replaced) request is ignored
  const translationRequestRef = React.useRef(0);
  const suggestionsChangeTimeoutRef = React.useRef(null);
  const llmSuggestionsChangeTimeoutRef = React.useRef(null);
  // id of the latest "Use AI Suggestions" click, so an earlier click's models check result is ignored
  const llmModelsCheckRef = React.useRef(0);
  // last `newSelections` seen for the current context; null right after a context change, so the
  // selections loading for the new check aren't mistaken for the user clearing them
  const prevNewSelectionsRef = React.useRef(null);
  // context in which the user removed all their selections (Clear, or deselecting every word);
  // suggestions are still fetched and listed there but not auto-applied over the user's choice
  const userClearedContextRef = React.useRef(null);
  // latest props, read when an async suggestion fetch finishes so its result is checked against the
  // check shown now rather than the values captured when the fetch started
  const latestRef = React.useRef({});

  latestRef.current = {
    contextId, mode, newSelections,
  };

  // this render's handlers, for use after an async wait (e.g. a model download) so they see the current
  // settings rather than the values captured when the wait started
  const latestHandlersRef = React.useRef({});
  latestHandlersRef.current = { applyLlmSuggestionsEnabled, openAiDialog };

  // AI suggestions can only be used when there is an AI to ask: the local AI server (selected, with models)
  // or an AI server URL. Otherwise "Use AI Suggestions" is shown (and treated) as off, while the saved
  // setting is kept so it comes back on once AI is set up.
  const aiConfigured = (llmUseLocalServer && localServerAvailable) || !!llmQueryUrl;
  const llmSuggestionsActive = llmSuggestionsEnabled && aiConfigured;

  // On unmount, clear any pending debounced settings saves so they don't fire after the component is gone
  React.useEffect(() => () => {
    [
      suggestionsChangeTimeoutRef,
      llmSuggestionsChangeTimeoutRef,
    ].forEach(timeoutRef => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    });
  }, []);

  let modeArea;
  const { direction: targetLanguageDirection = 'ltr' } = targetLanguageDetails || {};

  /**
   * Debounces a checking settings update.
   * @param {object} timeoutRef - React ref that stores the timeout ID
   * @param {object} newData - partial settings to save
   * @param {boolean} noRestart - true to save without restarting checks
   * @param {function} [callback] - optional function to run after saving
   */
  function debounceSettingsChange(timeoutRef, newData = {}, noRestart = false, callback) {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      saveSettingsForChecking_(newData, noRestart);

      if (callback) {
        callback();
      }
    }, 500);
  }

  /**
   * Returns the stable identifier for an AI model option.
   * @param {object|string} model - model object or model identifier
   * @returns {string|*} model ID, model name, or the original model value
   */
  function getModelId(model) {
    return model && (model.id || model.name) || model;
  }

  /**
   * Whether an entry from getModelsForChecking is a model: a model identifier, or an object with an id
   * that is typed as a model (`object: 'model'`, OpenAI/LM Studio format) or has no type.
   * @param {object|string} model - model object or model identifier
   * @returns {boolean}
   */
  function isModelEntry(model) {
    if (typeof model === 'string') {
      return !!model;
    }
    return !!getModelId(model) && (!model.object || model.object === 'model');
  }

  /**
   * Converts model response data into a sorted list of non-empty model identifiers.
   * @param {Array<object|string>} models - model objects or model identifiers
   * @returns {string[]} normalized model identifiers, sorted alphabetically
   */
  function normalizeModels(models = []) {
    return (Array.isArray(models) ? models : [])
      .filter(isModelEntry)
      .map(getModelId)
      .sort();
  }

  /**
   * Gets the size of each model that has one (e.g. the local AI server's models).
   * @param {Array<object|string>} models - model objects or model identifiers
   * @returns {Object<string, number>} - size in bytes, by model id
   */
  function getModelSizes(models = []) {
    const sizes = {};

    for (const model of (Array.isArray(models) ? models : [])) {
      if (isModelEntry(model) && Number.isFinite(model?.size)) {
        sizes[getModelId(model)] = model.size;
      }
    }
    return sizes;
  }

  /**
   * Gets the size of a model for the model selector, from the model data, or else (when using the local
   * server) from the local server status.
   * @param {string} model - model id
   * @param {boolean} useLocalServer - whether the local AI server is selected
   * @returns {number|undefined} - size in bytes, if known
   */
  function getModelSize(model, useLocalServer) {
    return modelSizes[model] ?? (useLocalServer ? localModelSizes[model] : undefined);
  }

  /**
   * Fetches available AI models for the configure AI dialog.
   * Updates the draft model list and selects the first returned model when the current
   * draft/current model is not available.
   * @param {string} baseUrl - base URL for the AI suggestion server
   * @param {string} apiToken - API token used by the AI suggestion server
   * @param {boolean} useLocalServer - true to use the consuming app's local AI server (baseUrl not needed)
   * @returns {Promise<void>}
   */
  async function fetchAvailableModels(baseUrl = llmQueryUrl, apiToken = llmApiToken, useLocalServer = llmUseLocalServer) {
    if (!getModelsForChecking || !(baseUrl || useLocalServer)) {
      return;
    }

    setFetchingModels(true);

    try {
      await delay(1);
      const results = await getModelsForChecking(getModelsOptions(baseUrl, apiToken, useLocalServer));
      const { models, error } = results || {};

      if (error) {
        console.log('fetchAvailableModels - Error fetching models', error);
        setDraftAvailableModels(null);
      } else {
        const _availableModels = normalizeModels(models);

        setModelSizes(sizes => ({ ...sizes, ...getModelSizes(models) }));
        setDraftAvailableModels(_availableModels);

        if (_availableModels.length) {
          // uses the latest draft, since the dialog may have just been opened with another model
          setDraftCurrentModel(draftModel => (
            _availableModels.includes(draftModel || currentModel) ? draftModel : _availableModels[0]
          ));
        }
      }
    } catch (e) {
      console.warn('fetchAvailableModels - error calling getModelsForChecking', e);
      setDraftAvailableModels(null);
    } finally {
      setFetchingModels(false);
    }
  }

  /**
   * Builds the options for getModelsForChecking.
   * @param {string} baseUrl - base URL for the AI suggestion server
   * @param {string} apiToken - API token used by the AI suggestion server
   * @param {boolean} useLocalServer - true to use the consuming app's local AI server
   * @returns {object} - with `localServer: true` (and no URL or token) when using the local server
   */
  function getModelsOptions(baseUrl, apiToken, useLocalServer) {
    return useLocalServer ? { localServer: true } : { baseUrl, apiToken };
  }

  /**
   * Initializes available models by fetching them from getModelsForChecking if suggestions and LLM
   * suggestions are enabled and a query URL is set (or the local AI server is used). Switches to the first available model if the
   * current model is missing or not in the list; if fetching fails, clears the list and falls back
   * to 'local-model'. Always marks initialization complete (once the fetch, if any, returns).
   * @param {boolean} suggestionsEnabled - whether suggestions are enabled
   * @param {boolean} llmSuggestionsEnabled - whether LLM suggestions are enabled
   * @param {string} llmQueryUrl - the URL for LLM queries
   * @param {string} currentModel - the currently selected model ID
   * @param {string} llmApiToken - the API token for LLM queries
   * @param {boolean} useLocalServer - true to use the consuming app's local AI server in place of llmQueryUrl
   */
  function initializeModels(suggestionsEnabled, llmSuggestionsEnabled, llmQueryUrl, currentModel, llmApiToken, useLocalServer) {
    if (suggestionsEnabled && llmSuggestionsEnabled && (llmQueryUrl || useLocalServer) && getModelsForChecking) {
      getModelsForChecking(getModelsOptions(llmQueryUrl, llmApiToken, useLocalServer)).then(results => {
        const { models, error } = results;

        if (!error) {
          const _availableModels = normalizeModels(models);

          setModelSizes(sizes => ({ ...sizes, ...getModelSizes(models) }));
          setAvailableModels(_availableModels);
          const modelNotValid = !currentModel || !_availableModels.includes(currentModel);

          if (modelNotValid && _availableModels.length) {
            const defaultModel = _availableModels[0] || 'local-model';
            console.log(`initializeModels - setting model to`, defaultModel);
            setCurrentModel(defaultModel);
          }
          setSuggestionsInit(true);
        } else {
          console.log(`initializeModels - Error fetching models`, error);
          setAvailableModels(null);
          setCurrentModel('local-model');
          // saveSettingsForChecking_({ currentModel: null });
          setSuggestionsInit(true);
        }
      });
    } else {
      setSuggestionsInit(true);
    }
  }

  /**
   * Whether the consuming app's local AI server can be used: it reports the server is available and has at
   * least one model. Also stores the local model sizes (localModelSizes) for the model selector.
   * @returns {Promise<boolean>}
   */
  async function isLocalServerUsable() {
    const { available, modelCount } = await getLocalServerInfo();
    return available && modelCount > 0;
  }

  /**
   * Gets whether the consuming app has a local AI server (it is bundled for this platform) and how many
   * models it has. Also stores the local model sizes (localModelSizes) for the model selector.
   * @returns {Promise<{available: boolean, modelCount: number}>} - not available when getLocalServerStatus
   *   isn't given or fails
   */
  async function getLocalServerInfo() {
    if (!getLocalServerStatus) {
      return { available: false, modelCount: 0 };
    }

    try {
      const {
        available, modelCount, modelSizes,
      } = (await getLocalServerStatus()) || {};
      setLocalModelSizes(modelSizes || {});
      return { available: !!available, modelCount: Number(modelCount) || 0 };
    } catch (e) {
      console.warn('getLocalServerInfo - error calling getLocalServerStatus', e);
      return { available: false, modelCount: 0 };
    }
  }

  /**
   * Lists the models of the consuming app's local AI server.
   * @returns {Promise<string[]|null>} - model ids, or null when they can't be listed
   */
  async function getLocalModelIds() {
    if (!getModelsForChecking) {
      return null;
    }

    try {
      const { models, error } = (await getModelsForChecking(getModelsOptions(null, null, true))) || {};
      return error ? null : normalizeModels(models);
    } catch (e) {
      console.warn('getLocalModelIds - error calling getModelsForChecking', e);
      return null;
    }
  }

  /**
   * Checks whether AI models can be used with the current AI settings, for turning on AI suggestions.
   * Checks the local AI server again, since models may have been downloaded or removed since mount, and
   * updates localServerAvailable. When no AI server URL is set and the local server now has models, the
   * local server is used. Otherwise, when an AI server URL is set, asks it for its models.
   * @returns {Promise<{hasModels: boolean, useLocalServer: boolean, localServerBundled: boolean}>} -
   *   `hasModels` is true when there is at least one model to use (or the models can't be checked because
   *   getModelsForChecking isn't given); `useLocalServer` is whether to use the local server;
   *   `localServerBundled` is whether the consuming app has a local AI server, with or without models
   */
  async function checkAiModelsAvailable() {
    const { available: localServerBundled, modelCount } = await getLocalServerInfo();
    const localServerUsable = localServerBundled && modelCount > 0;
    setLocalServerAvailable(localServerUsable);

    if (localServerUsable && (llmUseLocalServer || !llmQueryUrl)) {
      return {
        hasModels: true, useLocalServer: true, localServerBundled,
      };
    }

    let hasModels = false;

    if (llmQueryUrl) {
      if (!getModelsForChecking) {
        hasModels = true; // can't check, so leave it to the AI server
      } else {
        try {
          const { models, error } = (await getModelsForChecking(getModelsOptions(llmQueryUrl, llmApiToken, false))) || {};
          hasModels = !error && normalizeModels(models).length > 0;
        } catch (e) {
          console.warn('checkAiModelsAvailable - error calling getModelsForChecking', e);
        }
      }
    }
    return {
      hasModels, useLocalServer: false, localServerBundled,
    };
  }

  // If suggestions are not initialized (i.e. on mount), read the saved checking settings, restore them
  // into state, then initialize the available models (which marks suggestionsInit complete).
  React.useEffect(() => {
    let unmounted = false;

    async function restoreSettings() {
      const data = readSettingsForChecking?.();
      console.log(data);

      const localServerUsable = await isLocalServerUsable();

      if (unmounted) {
        return;
      }

      console.log(`isLocalServerUsable() returned ${localServerUsable}`);
      setLocalServerAvailable(localServerUsable);
      // when the setting has never been saved, use the local server if it can be used
      const defaultUseLocalServer = localServerUsable;

      const {
        currentModel = AI_SETTINGS_DEFAULTS.currentModel,
        llmSuggestionsEnabled = false,
        llmQueryUrl = AI_SETTINGS_DEFAULTS.llmQueryUrl,
        llmUseLocalServer = defaultUseLocalServer,
        llmApiToken = AI_SETTINGS_DEFAULTS.llmApiToken,
        llmMaximizeRequests = AI_SETTINGS_DEFAULTS.llmMaximizeRequests,
        llmEnableThinking = AI_SETTINGS_DEFAULTS.llmEnableThinking,
        llmUseAlignmentHistory = AI_SETTINGS_DEFAULTS.llmUseAlignmentHistory,
        llmTemperature = AI_SETTINGS_DEFAULTS.llmTemperature,
        llmGrouping = AI_SETTINGS_DEFAULTS.llmGrouping,
        llmExtraParams: savedLlmExtraParams,
        algorithmCertainConfidence: savedAlgorithmCertainConfidence, // undefined uses the consuming app's default
        suggestionsEnabled = true,
        suggestionsExpanded = true,
      } = data || {};
      console.log('restoring original settings', data);
      setSuggestionsEnabled(suggestionsEnabled);
      setLlmSuggestionsEnabled(llmSuggestionsEnabled);
      setLlmQueryUrl(llmQueryUrl);
      // forced off when the local server can't be used
      const useLocalServer = localServerUsable && !!llmUseLocalServer;
      setLlmUseLocalServer(useLocalServer);
      setLlmApiToken(llmApiToken);
      setLlmMaximizeRequests(llmMaximizeRequests);
      setLlmEnableThinking(!!llmEnableThinking);
      setLlmUseAlignmentHistory(!!llmUseAlignmentHistory);
      setLlmTemperature(Number.isFinite(Number(llmTemperature)) ? Number(llmTemperature) : AI_SETTINGS_DEFAULTS.llmTemperature);
      setLlmGrouping(normalizeLlmGrouping(llmGrouping));
      setLlmExtraParams(savedLlmExtraParams);
      setAlgorithmCertainConfidence(normalizeAlgorithmCertainConfidence(savedAlgorithmCertainConfidence));
      setCurrentModel(currentModel);
      setSuggestionsExpanded(suggestionsExpanded);

      if (data) {
        initializeModels(suggestionsEnabled, llmSuggestionsEnabled, llmQueryUrl, currentModel, llmApiToken, useLocalServer);
      } else {
        console.log('Error fetching settings');
        setSuggestionsInit(true);
      }
    }

    if (!suggestionsInit) {
      restoreSettings();
    }

    return () => {
      unmounted = true;
    };
  }, [
    suggestionsInit,
  ]);

  /**
   * Saves the current checking settings (suggestions and LLM configuration).
   * @param {object} newData - Optional partial settings to merge with current state
   * @param {boolean} noRestart - true to save without restarting checks
   */
  function saveSettingsForChecking_(newData = {}, noRestart = false) {
    const data = {
      suggestionsEnabled,
      llmSuggestionsEnabled,
      llmQueryUrl,
      llmUseLocalServer,
      llmApiToken,
      llmMaximizeRequests,
      llmEnableThinking,
      llmUseAlignmentHistory,
      llmTemperature,
      llmGrouping,
      llmExtraParams, // kept so saving the other settings doesn't drop it
      algorithmCertainConfidence,
      currentModel,
      suggestionsExpanded,
      ...newData,
    };

    // eslint-disable-next-line no-unused-expressions
    saveSettingsForChecking?.(data, noRestart);
  }

  /**
   * Applies suggestion results to component state (see {@link applySuggestionsForCurrentContext}).
   * Ignores the results if they are not for the check shown now (the user moved on while fetching).
   * Otherwise, groups adjacent selections in the best suggestion and stores all suggestions in bestSuggestions.
   * If in select mode and the suggestion has confidence and selections, applies it to local selection
   * state when forced, or when there are no current selections, the suggestion differs, and the user
   * hasn't cleared their selections for this check.
   * When done, even on error, clears the fetching state if it is still for `contextId`.
   * @param {object} contextId - context the suggestions were requested for
   * @param {object} results - suggestion response returned by getSuggestions
   * @param {boolean} force - true to replace current selections with the best suggestion
   * @returns {Promise<void>}
   */
  async function applySuggestions(contextId, results, force) {
    try {
      await applySuggestionsForCurrentContext(results, force);
    } finally {
      clearFetchingFor(contextId);
    }
  }

  /**
   * Clears the fetching state if it is still for `contextId`, so a fetch that finishes for a check
   * the user has left doesn't clear the fetching state of the check now shown.
   * @param {object} contextId - context the finished fetch was for
   */
  function clearFetchingFor(contextId) {
    setFetching(prevFetching => (isEqual(prevFetching, contextId) ? false : prevFetching));
  }

  /**
   * Shows the suggestion results and, when appropriate, applies the best one, but only if they are
   * for the check shown now. Uses the latest `mode` and `newSelections`, since they may have changed
   * while the suggestions were being fetched.
   * @param {object} results - suggestion response returned by getSuggestions
   * @param {boolean} force - true to replace current selections with the best suggestion
   * @returns {Promise<void>}
   */
  async function applySuggestionsForCurrentContext(results, force) {
    const {
      algorithmFallback,
      bestSelections: _suggestions,
      cached,
      contextId: _contextId,
      elapsedStr,
      error,
      llmError,
      model,
    } = results || {};

    // TRICKY - expects the _suggestions to be sorted with the best first
    const _bestSuggestion = _suggestions?.length && _suggestions[0] || { selections: false };
    await delay(1);

    const {
      contextId: currentContextId,
      mode: currentMode,
      newSelections: currentNewSelections,
    } = latestRef.current;
    const isInSelectMode = currentMode === 'select';

    if (isEqual(currentContextId, _contextId)) { // ignore a response for a check the user has left
      if (_bestSuggestion?.selections?.length > 1) {
        // group adjacent suggestions
        let _selections = [];

        for (const selection of _bestSuggestion.selections) {
          _selections = selectionHelpers.addSelectionToSelections(selection, _selections, verseText);
        }
        _bestSuggestion.selections = _selections;
      }

      // keep all suggestions
      setBestSuggestions({
        suggestions: _suggestions,
        algorithmFallback,
        cached,
        elapsedStr,
        error: error || llmError,
        model,
      });

      // console.log(`applySuggestions - same context - isInSelectMode=${isInSelectMode} confidence=${_bestSuggestion?.confidence} newSelections=`, { contextId, selections: _bestSuggestion?.selections });

      if (isInSelectMode && _bestSuggestion?.confidence && _bestSuggestion?.selections?.length) {
        const isSelectionCurrentlyEmpty = currentNewSelections?.length === 0;
        const isSuggestionSame = isEqual(_bestSuggestion.selections, currentNewSelections);
        const userClearedSelections = isEqual(userClearedContextRef.current, currentContextId);

        const apply = force || (isSelectionCurrentlyEmpty && !isSuggestionSame && !userClearedSelections);

        // console.log('applySuggestions - continuing =', {
        //   force, isSelectionCurrentlyEmpty, isSuggestionSame, apply,
        // });

        if (apply) {
          await delay(1);
          changeSelectionsInLocalState(_bestSuggestion.selections);
        } else {
          console.log('applySuggestions - not applying =', {
            force, isSelectionCurrentlyEmpty, isSuggestionSame, apply,
          });
        }

        await delay(1);
      } else {
        console.log('applySuggestions - selections not applicable');
      }
    } else {
      console.log('applySuggestions - not using result - context changed', { result: _contextId, current: currentContextId });
    }

    // console.log(`applySuggestions - CheckArea getSuggestions=${!!getSuggestions} suggestionsEnabled=${suggestionsEnabled} suggestions`, {
    //   bestSuggestions: _suggestions,
    //   newSelections,
    // });
  }

  /**
   * Fetches selection suggestions for the current context by calling getSuggestions with the
   * current suggestion and LLM settings, then passes the results to applySuggestions.
   * Does nothing unless suggestions are initialized and enabled and getSuggestions is defined.
   * Unless forced, also skips if a fetch is already in progress for the current context or there are
   * already new selections. A fetch still running for a different context does not block this one.
   * @param {boolean} [force=false] - if true, fetches even if there are existing selections or a fetch in progress
   */
  function fetchSelectionSuggestions(force = false) {
    // if force is true, we ignore if we already have selections
    const alreadyHaveNewSelections = force ? false : (newSelections && newSelections.length);

    // a fetch still running for a check the user has left must not block this one
    const isReadyForFetch = force || !isEqual(fetching, contextId);

    if (isReadyForFetch && suggestionsInit && suggestionsEnabled && !alreadyHaveNewSelections && getSuggestions) {
      setFetching({ ...contextId });

      delay(1).then(() => { // delay so that state is updated
        try {
          getSuggestions({
            alignedGLText,
            bookDetails,
            contextId,
            currentModel,
            force,
            llmApiToken,
            llmSuggestionsEnabled: llmSuggestionsActive,
            llmQueryUrl,
            llmUseLocalServer,
            llmTemperature,
            llmGrouping,
            llmExtraParams,
            llmMaximizeRequests,
            llmEnableThinking,
            algorithmCertainConfidence,
            targetLanguageDetails,
            verseText,
          }).then(results => applySuggestions(contextId, results, force))
            .catch(e => {
              console.warn(`fetchSelectionSuggestions - error getting suggestions`, e);
              clearFetchingFor(contextId);
            });
        } catch (e) {
          console.warn(`fetchSelectionSuggestions - error calling getSuggestions`, e);
          clearFetchingFor(contextId);
        }
      });
    }
  }

  /**
   * Starts a suggestion fetch if suggestions are initialized, the check has no saved selections,
   * and suggestions are not already being fetched for the current context.
   */
  function initiateSuggestions() {
    if (suggestionsInit) {
      const alreadyHaveSelections = selections?.length > 0;
      const alreadyFetchingCurrentContext = isEqual(contextId, fetching);

      if (!alreadyHaveSelections && !alreadyFetchingCurrentContext) {
        fetchSelectionSuggestions();
      }
    }
  }

  // When the context changes to a new check, clear the previous suggestions. If suggestions are
  // initialized, try to fetch suggestions for the new context; otherwise just clear the fetching state.
  React.useEffect(() => {
    setBestSuggestions(null);
    prevNewSelectionsRef.current = null;
    userClearedContextRef.current = null;

    if (suggestionsInit) {
      initiateSuggestions();
    } else {
      setFetching(false);
    }
  }, [
    contextId,
  ]);

  // Once suggestions initialization completes, try to fetch suggestions for the current context
  React.useEffect(() => {
    if (suggestionsInit) {
      initiateSuggestions();
    }
  }, [
    suggestionsInit,
  ]);

  // When the user's new selections are cleared (or change to empty), try to fetch suggestions again.
  // If the user emptied them in select mode for this same check, remember that so the fetched
  // suggestion is listed but not applied straight back over what they just cleared.
  React.useEffect(() => {
    const haveAlreadyMadeSelections = newSelections?.length > 0;
    const hadSelections = prevNewSelectionsRef.current?.length > 0;

    if (mode === 'select' && hadSelections && !haveAlreadyMadeSelections) {
      userClearedContextRef.current = { ...contextId };
    }
    prevNewSelectionsRef.current = newSelections;

    if (suggestionsInit && !haveAlreadyMadeSelections) {
      initiateSuggestions();
    }
  }, [
    newSelections,
  ]);


  /**
   * Updates suggestionsEnabled state from the "Enable Suggestions" checkbox, then debounces
   * saving the settings and reinitializing the available models.
   * @param {object} e - checkbox change event
   */
  function handleSuggestionsCheckbox(e) {
    const checked = !!e.target.checked;

    if (suggestionsEnabled !== checked) {
      setSuggestionsEnabled(checked);
      debounceSettingsChange(suggestionsChangeTimeoutRef, { suggestionsEnabled: checked }, false, () => {
        initializeModels(checked, llmSuggestionsEnabled, llmQueryUrl, currentModel, llmApiToken, llmUseLocalServer);
      });
    } else {
      debounceSettingsChange(suggestionsChangeTimeoutRef, {}, false, () => {
        initializeModels(checked, llmSuggestionsEnabled, llmQueryUrl, currentModel, llmApiToken, llmUseLocalServer);
      });
    }
  }

  /**
   * Handles the "Use AI Suggestions" checkbox. When it is turned on, first checks that there are AI models
   * to use (see {@link checkAiModelsAvailable}), and if there are opens the configure AI dialog. If there are none, the checkbox is turned back off and:
   * when the consuming app has a local AI server and can open its download models dialog
   * (openDownloadModelsDialog), the user is asked whether to download an AI model; otherwise the user is
   * told what to do: download models (Actions / Check for model updates) when the consuming app has a
   * local AI server, or else configure an AI server (the configure AI dialog is opened for this).
   * @param {object} e - checkbox change event
   */
  function handleLlmSuggestionsCheckbox(e) {
    const checked = !!e.target.checked;
    // a newer click makes the result of a models check still running out of date
    const checkId = ++llmModelsCheckRef.current;

    if (!checked || llmSuggestionsActive) {
      applyLlmSuggestionsEnabled(checked, llmUseLocalServer);
      return;
    }

    setLlmSuggestionsEnabled(true); // show it checked while checking for models

    checkAiModelsAvailable().then(({
      hasModels, useLocalServer, localServerBundled,
    }) => {
      if (checkId !== llmModelsCheckRef.current) {
        return;
      }

      if (hasModels) {
        latestHandlersRef.current.applyLlmSuggestionsEnabled(true, useLocalServer);
        latestHandlersRef.current.openAiDialog({ useLocalServer });
      } else {
        setLlmSuggestionsEnabled(false);

        if (localServerBundled && openDownloadModelsDialog) {
          setDownloadModelsPromptOpen(true);
        } else {
          openAlertDialog(translate(localServerBundled ? 'suggestions.no_local_ai_models' : 'suggestions.no_ai_server'));

          if (!localServerBundled) {
            latestHandlersRef.current.openAiDialog();
          }
        }
      }
    }).catch(err => {
      console.warn('handleLlmSuggestionsCheckbox - error checking for AI models', err);

      if (checkId === llmModelsCheckRef.current) {
        setLlmSuggestionsEnabled(false);
      }
    });
  }

  /**
   * Closes the "download an AI model?" prompt. When the user chose to download, opens the consuming app's
   * download models dialog, and once it closes (if it returns a promise) checks for models again. If a model
   * was downloaded, AI suggestions are turned on using the local AI server and that model (the first one when
   * there are several), and the configure AI dialog is opened. If none was downloaded but there are models to
   * use, they are turned on with the current settings. Nothing is shown when there still are none.
   * @param {boolean} download - true when the user chose to download a model
   */
  function handleDownloadModelsPrompt(download) {
    setDownloadModelsPromptOpen(false);

    if (!download) {
      return;
    }

    // a click on "Use AI Suggestions" while downloading makes this check out of date
    const checkId = ++llmModelsCheckRef.current;

    async function downloadAndUseModel() {
      // the consuming app doesn't say which models were downloaded, so compare the lists
      const modelsBefore = await getLocalModelIds();
      await openDownloadModelsDialog();
      const { hasModels, useLocalServer } = await checkAiModelsAvailable();
      const modelsAfter = await getLocalModelIds();
      const downloadedModel = modelsBefore && modelsAfter &&
        modelsAfter.find(model => !modelsBefore.includes(model));

      if (!(hasModels || downloadedModel) || checkId !== llmModelsCheckRef.current) {
        return;
      }

      const useLocal = !!downloadedModel || useLocalServer;
      latestHandlersRef.current.applyLlmSuggestionsEnabled(true, useLocal, downloadedModel || undefined);
      latestHandlersRef.current.openAiDialog({ useLocalServer: useLocal, model: downloadedModel || undefined });
    }

    downloadAndUseModel().catch(err => {
      console.warn('handleDownloadModelsPrompt - error downloading models', err);
    });
  }

  /**
   * Sets llmSuggestionsEnabled (and llmUseLocalServer and currentModel), then debounces saving the settings and
   * reinitializing the available models.
   * @param {boolean} checked - whether AI suggestions are on
   * @param {boolean} useLocalServer - whether to use the consuming app's local AI server
   * @param {string} [model] - AI model to use, the current one by default
   */
  function applyLlmSuggestionsEnabled(checked, useLocalServer, model = currentModel) {
    const newData = { llmSuggestionsEnabled: checked };

    setLlmSuggestionsEnabled(checked);

    if (useLocalServer !== llmUseLocalServer) {
      setLlmUseLocalServer(useLocalServer);
      newData.llmUseLocalServer = useLocalServer;
    }

    if (model !== currentModel) {
      setCurrentModel(model);
      newData.currentModel = model;
    }

    debounceSettingsChange(llmSuggestionsChangeTimeoutRef, newData, false, () => {
      initializeModels(suggestionsEnabled, checked, llmQueryUrl, model, llmApiToken, useLocalServer);
    });
  }

  /**
   * Updates draftLlmQueryUrl state from the AI server URL input in the configure AI dialog.
   * @param {object} e - input change event
   */
  function handleLlmQueryUrlChange(e) {
    setDraftLlmQueryUrl(e.target.value);
  }

  /**
   * Updates draftLlmEnableThinking state from the "enable thinking" checkbox in the configure AI dialog.
   * @param {object} e - checkbox change event
   */
  function handleLlmEnableThinkingCheckbox(e) {
    setDraftLlmEnableThinking(!!e.target.checked);
  }

  /**
   * Updates draftLlmUseAlignmentHistory state from the "use word alignments" checkbox in the configure AI dialog.
   * @param {object} e - checkbox change event
   */
  function handleLlmUseAlignmentHistoryCheckbox(e) {
    setDraftLlmUseAlignmentHistory(!!e.target.checked);
  }

  /**
   * Updates draftLlmUseLocalServer state from the "use local server" checkbox in the configure AI dialog.
   * @param {object} e - checkbox change event
   */
  function handleLlmUseLocalServerCheckbox(e) {
    setDraftLlmUseLocalServer(!!e.target.checked);
  }

  /**
   * Updates draftLlmApiToken state from the AI API token input in the configure AI dialog.
   * @param {object} e - input change event
   */
  function handleLlmApiTokenChange(e) {
    setDraftLlmApiToken(e.target.value);
  }

  /**
   * Updates draftLlmMaximizeRequests state from the maximum AI requests checkbox in the configure AI dialog.
   * @param {object} e - checkbox change event
   */
  function handleMaximumAiRequestsCheckbox(e) {
    setDraftLlmMaximizeRequests(!!e.target.checked);
  }

  /**
   * Updates draftLlmTemperature state from the AI temperature input in the configure AI dialog,
   * clamped to the range 0 to 1. Non-numeric input is ignored.
   * @param {object} e - input change event
   */
  function handleLlmTemperatureChange(e) {
    const value = Number(e.target.value);
    const normalizedValue = Math.min(1, Math.max(0, value));

    if (Number.isFinite(value)) {
      setDraftLlmTemperature(normalizedValue);
    }
  }

  /**
   * Updates draftLlmGrouping state from the suggestion request group size input in the configure AI
   * dialog, normalized to an integer from 1 to 10. Non-numeric input is ignored.
   * @param {object} e - input change event
   */
  function handleLlmGroupingChange(e) {
    const value = Number(e.target.value);

    if (Number.isFinite(value)) {
      setDraftLlmGrouping(normalizeLlmGrouping(value));
    }
  }

  /**
   * Updates draftAlgorithmCertainConfidence state from the algorithm certain confidence input in the
   * configure AI dialog. Empty input is kept (meaning use the default); other values are clamped to
   * 0 to 100, and non-numeric input is ignored.
   * @param {object} e - input change event
   */
  function handleAlgorithmCertainConfidenceChange(e) {
    const { value } = e.target;

    if (value === '') {
      setDraftAlgorithmCertainConfidence('');
    } else if (Number.isFinite(Number(value))) {
      setDraftAlgorithmCertainConfidence(normalizeAlgorithmCertainConfidence(value));
    }
  }

  /**
   * Toggles the expanded/collapsed state of the suggestions settings panel and saves it to settings.
   * @param {boolean} enable - true to expand the panel, false to collapse it
   */
  function handleSuggestionsExpanded(enable) {
    if (enable !== suggestionsExpanded) {
      setSuggestionsExpanded(enable);
      saveSettingsForChecking_({ suggestionsExpanded: enable });
    }
  }

  /**
   * Updates draftCurrentModel state from the AI model text input or available models selector
   * in the configure AI dialog. Falls back to 'local-model' if empty.
   * @param {object} e - input or select change event
   */
  function handleCurrentModelChange(e) {
    setDraftCurrentModel(e.target.value || 'local-model');
  }

  switch (mode) {
  case 'edit':
    modeArea = (
      <EditVerseArea
        tags={tags}
        verseText={unfilteredVerseText}
        isVerseChanged={isVerseChanged}
        handleTagsCheckbox={handleTagsCheckbox}
        handleEditVerse={handleEditVerse}
        checkIfVerseChanged={checkIfVerseChanged}
        languageDirection={targetLanguageDirection}
        translate={translate}
        targetLanguageFont={targetLanguageFont}
        targetLanguageFontSize={targetLanguageFontSize}
      />
    );
    break;
  case 'comment':
    modeArea = (
      <CommentArea
        comment={comment}
        translate={translate}
        handleComment={handleComment}
        checkIfCommentChanged={checkIfCommentChanged}
      />
    );
    break;
  case 'select':
    modeArea = (
      <div style={{
        WebkitUserSelect: 'none', display: 'flex', flex: '1', justifyContent: 'center', alignItems: 'center', overflow: 'auto',
      }}>
        <InstructionsArea
          verseText={verseText}
          selections={selections}
          alignedGLText={alignedGLText}
          mode={mode}
          translate={translate}
          invalidated={invalidated}
          targetLanguageFont={targetLanguageFont}
          targetLanguageFontSize={targetLanguageFontSize}
          targetLanguageDirection={targetLanguageDirection}
        />
      </div>);
    break;
  case 'default':
  default:
    modeArea = (
      <div style={{
        WebkitUserSelect: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%',
      }}>
        <InstructionsArea
          dontShowTranslation={true}
          verseText={verseText}
          selections={selections}
          alignedGLText={alignedGLText}
          translate={translate}
          invalidated={invalidated}
          nothingToSelect={nothingToSelect}
          targetLanguageFont={targetLanguageFont}
          targetLanguageFontSize={targetLanguageFontSize}
          targetLanguageDirection={targetLanguageDirection}
        />
      </div>
    );
  }

  let reference = contextId.reference;

  if (contextId.verseSpan) { // if are in a verse span, use it
    reference = {
      ...contextId.reference,
      verse: contextId.verseSpan,
    };
  }

  const isInSelectMode = mode === 'select';
  const expandSuggestionsDetails = suggestionsExpanded && isInSelectMode;

  /**
   * Asks the AI to translate the current selections from the target language into the gateway
   * language, showing the result in the Translate Selection dialog. Uses the saved AI settings.
   */
  function translateSelection() {
    const selectionText = getSelectionsText(verseText, newSelections);

    if (!selectionText || !getAiResponse) {
      return;
    }

    const requestId = ++translationRequestRef.current;
    const { systemPrompt, prompt } = buildTranslateSelectionPrompt({
      selectionText,
      targetLanguageDetails,
      gatewayLanguageCode,
    });
    const isCurrentRequest = () => translationRequestRef.current === requestId;

    setTranslation({ selectionText, translating: true });

    Promise.resolve().then(() => getAiResponse({
      prompt,
      systemPrompt,
      currentModel,
      llmApiToken,
      llmQueryUrl,
      llmUseLocalServer,
      llmTemperature,
      llmEnableThinking,
      llmExtraParams,
    })).then(results => {
      if (isCurrentRequest()) {
        const response = results?.response?.trim();

        setTranslation({
          selectionText,
          translating: false,
          response,
          error: results?.error || !response,
          model: results?.model,
          elapsedStr: results?.elapsedStr,
        });
      }
    }).catch(e => {
      console.warn(`translateSelection - error getting AI response`, e);

      if (isCurrentRequest()) {
        setTranslation({
          selectionText, translating: false, error: true,
        });
      }
    });
  }

  /**
   * Closes the Translate Selection dialog; a translation still in progress is ignored when it finishes.
   */
  function closeTranslation() {
    translationRequestRef.current++;
    setTranslation(null);
  }

  const canTranslateSelection = !!getSelectionsText(verseText, newSelections) &&
    !!(llmQueryUrl || (llmUseLocalServer && localServerAvailable));

  /**
   * Opens the AI configuration dialog and copies saved AI settings into draft state.
   * @param {object} [options] - given when AI suggestions were just turned on; the models are then fetched
   * @param {boolean} [options.useLocalServer] - whether the local AI server is used
   * @param {string} [options.model] - AI model to show, the current one by default
   */
  function openAiDialog({ useLocalServer, model = currentModel } = {}) {
    setDraftLlmQueryUrl(llmQueryUrl || '');
    setDraftLlmUseLocalServer(useLocalServer ?? llmUseLocalServer);
    // models may have been added or removed since mount, so check again
    isLocalServerUsable().then(usable => {
      setLocalServerAvailable(usable);

      if (!usable) {
        setDraftLlmUseLocalServer(false);
      }
    });
    setDraftLlmApiToken(llmApiToken || '');
    setDraftLlmMaximizeRequests(llmMaximizeRequests);
    setDraftLlmEnableThinking(llmEnableThinking);
    setDraftLlmUseAlignmentHistory(llmUseAlignmentHistory);
    setDraftLlmTemperature(llmTemperature);
    setDraftLlmGrouping(llmGrouping);
    setDraftAlgorithmCertainConfidence(algorithmCertainConfidence ?? '');
    setDraftCurrentModel(model || '');
    setAiDialogOpen(true);
    setDraftAvailableModels(availableModels);

    if (useLocalServer !== undefined) {
      fetchAvailableModels(llmQueryUrl, llmApiToken, useLocalServer);
    }
  }

  /**
   * Closes the AI configuration dialog without saving draft changes.
   */
  function cancelAiDialog() {
    setAiDialogOpen(false);
  }

  /**
   * Resets the draft settings in the configure AI dialog to their defaults, except the AI server URL
   * and API token, which are kept so the user doesn't have to enter them again. Nothing is saved
   * until the user clicks Save, so Cancel still keeps the current settings.
   */
  function resetAiDialogToDefaults() {
    setDraftLlmUseLocalServer(localServerAvailable);
    setDraftLlmMaximizeRequests(AI_SETTINGS_DEFAULTS.llmMaximizeRequests);
    setDraftLlmEnableThinking(AI_SETTINGS_DEFAULTS.llmEnableThinking);
    setDraftLlmUseAlignmentHistory(AI_SETTINGS_DEFAULTS.llmUseAlignmentHistory);
    setDraftLlmTemperature(AI_SETTINGS_DEFAULTS.llmTemperature);
    setDraftLlmGrouping(AI_SETTINGS_DEFAULTS.llmGrouping);
    setDraftAlgorithmCertainConfidence(''); // empty uses the consuming app's default
    setDraftCurrentModel(AI_SETTINGS_DEFAULTS.currentModel);
    // the model list may be for a different server if use local server changed
    setDraftAvailableModels(null);
  }

  /**
   * Saves draft AI configuration (URL, use local server, API token, maximize requests, enable thinking,
   * use word alignments, temperature, grouping,
   * algorithm certain confidence, and model)
   * to component state and persisted checking settings (without restarting checks, unless AI suggestions were
   * just turned on).
   * Reinitializes available models with the saved AI server configuration and closes the dialog.
   */
  function saveAiDialog() {
    const normalizedModel = draftCurrentModel || 'local-model';
    // the local server checkbox shows unchecked when the local server can't be used, so save it that way
    const useLocalServer = localServerAvailable && draftLlmUseLocalServer;
    const normalizedCertainConfidence = normalizeAlgorithmCertainConfidence(draftAlgorithmCertainConfidence);

    // turning on AI suggestions opens this dialog and saves after a delay; everything is saved here, so drop
    // that save or it would put back the settings from before the dialog. Like that save, restart the checks.
    const noRestart = !llmSuggestionsChangeTimeoutRef.current;
    clearTimeout(llmSuggestionsChangeTimeoutRef.current);
    llmSuggestionsChangeTimeoutRef.current = null;

    setLlmQueryUrl(draftLlmQueryUrl);
    setLlmUseLocalServer(useLocalServer);
    setLlmApiToken(draftLlmApiToken);
    setLlmMaximizeRequests(draftLlmMaximizeRequests);
    setLlmEnableThinking(draftLlmEnableThinking);
    setLlmUseAlignmentHistory(draftLlmUseAlignmentHistory);
    setLlmTemperature(draftLlmTemperature);
    setLlmGrouping(draftLlmGrouping);
    setAlgorithmCertainConfidence(normalizedCertainConfidence);
    setCurrentModel(normalizedModel);
    setAvailableModels(draftAvailableModels);

    saveSettingsForChecking_({
      llmQueryUrl: draftLlmQueryUrl,
      llmUseLocalServer: useLocalServer,
      llmApiToken: draftLlmApiToken,
      llmMaximizeRequests: draftLlmMaximizeRequests,
      llmEnableThinking: draftLlmEnableThinking,
      llmUseAlignmentHistory: draftLlmUseAlignmentHistory,
      llmTemperature: draftLlmTemperature,
      llmGrouping: draftLlmGrouping,
      algorithmCertainConfidence: normalizedCertainConfidence,
      currentModel: normalizedModel,
    }, noRestart);

    initializeModels(
      suggestionsEnabled,
      llmSuggestionsEnabled,
      draftLlmQueryUrl,
      normalizedModel,
      draftLlmApiToken,
      useLocalServer,
    );

    setAiDialogOpen(false);
  }

  /**
   * Renders one suggestion as a numbered line listing its selected text and confidence.
   * @param {object} suggestion - a suggestion from bestSuggestions.suggestions
   * @param {object[]} [suggestion.selections] - suggested selections, each with a `text` property
   * @param {number} [suggestion.confidence] - confidence percentage (0-100)
   * @param {number} index - position of the suggestion in the list; also used as the React key
   * @returns {JSX.Element}
   */
  function showSuggestion(suggestion, index) {
    const hasSelections = !!suggestion?.selections?.length;

    function generateSuggestionLine() {
      const selectionsText = suggestion.selections.map(selection => selection.text).join(', ');
      const translateSuggestionItem = selectionsValue => translate('suggestions.suggestion_item', {
        number: index + 1,
        selections: selectionsValue,
        confidence: suggestion.confidence || 0,
      });
      // translate with a marker in place of the selections so the selections can be rendered in the
      // target-language font and size while keeping the locale's word order
      const parts = splitOnPlaceholder(translateSuggestionItem(PLACEHOLDER_MARKER));
      let source = translate('suggestions.source_ai');

      if (suggestion.isAlgorithmSuggestion) {
        if (suggestion.isAiSuggestion) {
          source = translate('suggestions.source_ai_app');
        } else {
          source = translate('suggestions.source_app');
        }
      }

      if (!parts) { // locale string has no {selections}, so fall back to the plain string
        return translateSuggestionItem(selectionsText) + ' ' + source;
      }
      return [
        parts.before,
        <TargetLanguageText
          key="selections"
          fontClassName={targetLanguageFontClassName}
          fontSize={targetLanguageFontSize}
          dir={targetLanguageDirection}
        >
          {selectionsText}
        </TargetLanguageText>,
        parts.after + ' ' + source,
      ];
    }

    return <div key={index}>
      {hasSelections
        ? generateSuggestionLine()
        : translate('suggestions.no_selections_item', { number: index + 1 })}
      {hasSelections &&
        <button
          type='button'
          title={translate('suggestions.apply_tooltip')}
          onClick={() => applySuggestion(suggestion)}
          style={{ cursor: 'pointer', marginLeft: '8px' }}
        >
          {translate('suggestions.apply')}
        </button>
      }
    </div>;
  }

  /**
   * Replaces the current selections with the selections from a suggestion. Adjacent and
   * overlapping selections are merged first, the same way the best suggestion is grouped.
   * @param {object} suggestion - a suggestion from bestSuggestions.suggestions
   * @param {object[]} suggestion.selections - suggested selections to apply
   */
  function applySuggestion(suggestion) {
    const selections = selectionHelpers.optimizeSelections(verseText, suggestion.selections);
    changeSelectionsInLocalState(selections);
  }

  /**
   * Gets the model reported for the current suggestions and whether they came from the
   * selection-history algorithm (model '_ALGORITHM_') rather than an AI model.
   * @returns {{model: string, isAlgorithmSuggestion: boolean}} the model name (localized 'Unknown' if
   *   none was reported), and true if the suggestions came from the algorithm
   */
  function checkIfAlgorithm() {
    let model = bestSuggestions?.model || translate('suggestions.unknown_model');
    const isAlgorithmSuggestion = model === '_ALGORITHM_';
    return { model, isAlgorithmSuggestion };
  }

  /**
   * Returns a label for the source of the current suggestions, used in the suggestions heading.
   * Results from the selection-history algorithm (model '_ALGORITHM_') are labeled 'Previous Selections';
   * otherwise the model name is quoted and followed by ' Model' ('Unknown' if no model was reported).
   * @returns {string} display label for the suggestion source
   */
  function showSuggestionModel() {
    const { model, isAlgorithmSuggestion } = checkIfAlgorithm();

    if (isAlgorithmSuggestion) { // this actually did not come from a model, but algorithm on selection history
      return translate('suggestions.previous_selections');
    }
    return translate('suggestions.model_name', { model });
  }

  /**
   * Renders every suggestion in bestSuggestions, followed by the response details: error or
   * algorithm-fallback notice, elapsed time, whether the result was cached, and the model used.
   * Shows 'No suggestions' when the list is empty.
   * @returns {JSX.Element}
   */
  function showSuggestions() {
    const suggestions = bestSuggestions?.suggestions || [];

    return <>
      {suggestions.length
        ? suggestions.map((suggestion, index) => showSuggestion(suggestion, index))
        : <div>{translate('suggestions.no_suggestions')}</div>
      }
      { (bestSuggestions?.error || bestSuggestions?.algorithmFallback) &&
        <div>
          {bestSuggestions.error && ' ' + translate('suggestions.ai_error')}
          {bestSuggestions.algorithmFallback && ' ' + translate('suggestions.algorithm_fallback')}
        </div>
      }
      <div>
        {translate('suggestions.elapsed', { seconds: bestSuggestions?.elapsedStr || '0' })}
        {bestSuggestions?.cached && ' ' + translate('suggestions.cached')}
      </div>
    </>;
  }

  const modelText = showSuggestionModel();

  /**
   * Gets the localized title for the box around the suggestions list, naming where the suggestions came from:
   * 'Suggestions from Previous Selections:' for algorithm results, otherwise 'Suggestions From <model>:'.
   * @returns {string}
   */
  function getHeadingText() {
    const { isAlgorithmSuggestion } = checkIfAlgorithm();
    const messageText = isAlgorithmSuggestion ?
      translate('suggestions.heading_previous_selections') :
      translate('suggestions.heading_model', { source: modelText });
    return messageText;
  }

  /**
   * Renders the model selector options, labeled with the model size when known, sorted by size (smallest
   * first) and then by name. Models with no known size come last, sorted by name.
   * @returns {JSX.Element[]}
   */
  function getAvailableModelOptions() {
    const models = draftAvailableModels.map(model => ({
      model,
      bytes: getModelSize(model, draftLlmUseLocalServer),
    }));
    const hasSize = bytes => Number.isFinite(bytes) && bytes > 0; // same test as formatSizeInG

    models.sort((a, b) => {
      const aHasSize = hasSize(a.bytes);
      const bHasSize = hasSize(b.bytes);

      if (aHasSize !== bHasSize) {
        return aHasSize ? -1 : 1;
      }

      if (aHasSize && a.bytes !== b.bytes) {
        return a.bytes - b.bytes;
      }
      return a.model.localeCompare(b.model, undefined, { sensitivity: 'base' });
    });

    return models.map(({ model, bytes }) => {
      const size = formatSizeInG(bytes, translate);
      return (
        <option key={model} value={model}>
          {size ? `${size} - ${model}` : model}
        </option>
      );
    });
  }

  return (
    <div className='check-area'>
      {mode === 'select' ?
        <SelectionArea
          mode={mode}
          translate={translate}
          verseText={verseText}
          bookDetails={bookDetails}
          targetBible={targetBible}
          selections={newSelections}
          toolsSettings={toolsSettings}
          reference={reference}
          setToolSettings={setToolSettings}
          openAlertDialog={openAlertDialog}
          maximumSelections={maximumSelections}
          targetLanguageFont={targetLanguageFont}
          targetLanguageDetails={targetLanguageDetails}
          changeSelectionsInLocalState={changeSelectionsInLocalState}
        />
        :
        <DefaultArea
          translate={translate}
          verseText={verseText}
          selections={selections}
          targetBible={targetBible}
          bookDetails={bookDetails}
          toolsSettings={toolsSettings}
          reference={reference}
          setToolSettings={setToolSettings}
          validateSelections={validateSelections}
          targetLanguageFont={targetLanguageFont}
          targetLanguageDetails={targetLanguageDetails}
        />
      }
      <div style={{
        borderLeft: '1px solid var(--border-color)',
        flex: 1,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}>
        {getSuggestions &&
          <div style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            flexDirection: 'column',
            gap: 0,
            flexShrink: 0,
          }}>
            {isInSelectMode &&
              <button
                type='button'
                title={suggestionsExpanded ? translate('suggestions.hide_settings_tooltip') : translate('suggestions.show_settings_tooltip')}
                onClick={() => handleSuggestionsExpanded(!suggestionsExpanded)}
                style={{ cursor: 'pointer' }}
              >
                {suggestionsExpanded ? translate('suggestions.hide_settings') : translate('suggestions.show_settings')}
              </button>
            }

            {expandSuggestionsDetails &&
              <React.Fragment>
                <label title={translate('suggestions.enable_suggestions_tooltip')}>
                  <input
                    type='checkbox'
                    checked={suggestionsEnabled}
                    onChange={handleSuggestionsCheckbox}
                  />
                  {' ' + translate('suggestions.enable_suggestions')}
                </label>

                <label title={translate('suggestions.use_ai_tooltip')}>
                  <input
                    type='checkbox'
                    checked={llmSuggestionsActive}
                    onChange={handleLlmSuggestionsCheckbox}
                  />
                  {' ' + translate('suggestions.use_ai')}
                </label>

                <button
                  type='button'
                  title={translate('suggestions.configure_ai_tooltip')}
                  onClick={() => openAiDialog()}
                  style={{ cursor: 'pointer', margin: '10px' }}
                >
                  {translate('suggestions.configure_ai')}
                </button>

                <Dialog
                  open={aiDialogOpen}
                  onClose={cancelAiDialog}
                  fullWidth
                >
                  <DialogTitle>
                    {/* DialogTitle's own heading styles override a style set on DialogTitle itself */}
                    <span style={TITLE_STYLE}>{translate('suggestions.configure_ai')}</span>
                  </DialogTitle>
                  <DialogContent>
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}>
                      <label
                        title={translate('suggestions.use_local_server_tooltip')}
                        style={localServerAvailable ? undefined : DISABLED_TEXT_STYLE}
                      >
                        <input
                          type='checkbox'
                          checked={localServerAvailable && draftLlmUseLocalServer}
                          onChange={handleLlmUseLocalServerCheckbox}
                          disabled={!localServerAvailable}
                          style={localServerAvailable ? undefined : { cursor: 'not-allowed' }}
                        />
                        {' ' + translate('suggestions.use_local_server')}
                      </label>


                      <div>
                        <label title={translate('suggestions.ai_model_tooltip')}>
                          {' ' + translate('suggestions.ai_model') + ' '}
                          <input
                            type='text'
                            value={draftCurrentModel || ''}
                            onChange={handleCurrentModelChange}
                            placeholder={translate('suggestions.ai_model_placeholder')}
                          />
                          {draftAvailableModels && draftAvailableModels.length > 0 &&
                            <select
                              value={draftAvailableModels.includes(draftCurrentModel) ? draftCurrentModel : ''}
                              onChange={handleCurrentModelChange}
                              title={translate('suggestions.available_models_tooltip')}
                            >
                              <option value=''>{translate('suggestions.available_models')}</option>
                              {getAvailableModelOptions()}
                            </select>
                          }
                        </label>

                        <button
                          type='button'
                          title={translate('suggestions.get_models_tooltip')}
                          onClick={() => fetchAvailableModels(draftLlmQueryUrl, draftLlmApiToken, draftLlmUseLocalServer)}
                          disabled={fetchingModels || !(draftLlmQueryUrl || draftLlmUseLocalServer) || !getModelsForChecking}
                          style={{ cursor: fetchingModels ? 'default' : 'pointer' }}
                        >
                          {fetchingModels ? translate('suggestions.getting_models') : translate('suggestions.get_models')}
                        </button>
                      </div>

                      <div style={{ marginTop: '10px', marginBottom: '10px' }}>
                        <button
                          type='button'
                          title={translate('suggestions.reset_ai_defaults_tooltip')}
                          onClick={resetAiDialogToDefaults}
                          disabled={fetchingModels}
                          style={{ cursor: fetchingModels ? 'default' : 'pointer' }}
                        >
                          {translate('suggestions.reset_ai_defaults')}
                        </button>
                      </div>
                    </div>

                    <fieldset style={EXPERT_SETTINGS_STYLE}>
                      <legend style={BOX_LEGEND_STYLE}>
                        {translate('suggestions.expert_settings')}
                      </legend>

                      <label title={translate('suggestions.maximize_requests_tooltip')}>
                        <input
                          type='checkbox'
                          checked={draftLlmMaximizeRequests}
                          onChange={handleMaximumAiRequestsCheckbox}
                        />
                        {' ' + translate('suggestions.maximize_requests')}
                      </label>

                      <label title={translate('suggestions.enable_thinking_tooltip')}>
                        <input
                          type='checkbox'
                          checked={draftLlmEnableThinking}
                          onChange={handleLlmEnableThinkingCheckbox}
                        />
                        {' ' + translate('suggestions.enable_thinking')}
                      </label>

                      <label title={translate('suggestions.use_alignment_history_tooltip')}>
                        <input
                          type='checkbox'
                          checked={draftLlmUseAlignmentHistory}
                          onChange={handleLlmUseAlignmentHistoryCheckbox}
                        />
                        {' ' + translate('suggestions.use_alignment_history')}
                      </label>

                      <label
                        title={translate('suggestions.ai_server_url_tooltip')}
                        style={draftLlmUseLocalServer ? DISABLED_TEXT_STYLE : undefined}
                      >
                        {' ' + translate('suggestions.ai_server_url') + ' '}
                        <input
                          type='text'
                          value={draftLlmQueryUrl}
                          onChange={handleLlmQueryUrlChange}
                          disabled={draftLlmUseLocalServer}
                          style={draftLlmUseLocalServer ? DISABLED_INPUT_STYLE : undefined}
                          placeholder={translate('suggestions.ai_server_url_placeholder')}
                        />
                      </label>
                      <label title={translate('suggestions.api_token_tooltip')}>
                        {' ' + translate('suggestions.api_token') + ' '}
                        <input
                          type='password'
                          value={draftLlmApiToken}
                          onChange={handleLlmApiTokenChange}
                          placeholder={translate('suggestions.api_token_placeholder')}
                        />
                      </label>

                      <label title={translate('suggestions.temperature_tooltip')}>
                        {' ' + translate('suggestions.temperature') + ' '}
                        <input
                          type='number'
                          min='0'
                          max='1'
                          step='0.1'
                          value={draftLlmTemperature}
                          onChange={handleLlmTemperatureChange}
                        />
                      </label>

                      <label title={translate('suggestions.group_size_tooltip')}>
                        {' ' + translate('suggestions.group_size') + ' '}
                        <input
                          type='number'
                          min='1'
                          max='10'
                          step='1'
                          value={draftLlmGrouping}
                          onChange={handleLlmGroupingChange}
                        />
                      </label>

                      <label title={translate('suggestions.algorithm_certain_confidence_tooltip')}>
                        {' ' + translate('suggestions.algorithm_certain_confidence') + ' '}
                        <input
                          type='number'
                          min='0'
                          max='100'
                          step='1'
                          value={draftAlgorithmCertainConfidence ?
                            draftAlgorithmCertainConfidence :
                            (defaultAlgorithmCertainConfidence ?? '')}
                          onChange={handleAlgorithmCertainConfidenceChange}
                          placeholder={translate('suggestions.algorithm_certain_confidence_placeholder')}
                        />
                      </label>
                    </fieldset>

                  </DialogContent>
                  <DialogActions>
                    <button
                      type='button'
                      className='btn-second'
                      onClick={() => cancelAiDialog()}
                    >
                      {translate('suggestions.cancel')}
                    </button>
                    <button
                      type='button'
                      className='btn-prime'
                      onClick={() => saveAiDialog()}
                    >
                      {translate('suggestions.save')}
                    </button>
                  </DialogActions>
                </Dialog>

                { isEqual(fetching, contextId) &&
                  <div>{translate('suggestions.fetching')}</div>
                }

              </React.Fragment>
            }

            {bestSuggestions &&
              <fieldset style={SUGGESTIONS_BOX_STYLE}>
                <legend style={BOX_LEGEND_STYLE}>
                  {getHeadingText()}
                </legend>

                {showSuggestions()}
              </fieldset>
            }

            {
              <button
                type='button'
                title={translate('suggestions.refresh_tooltip')}
                onClick={() => fetchSelectionSuggestions(true)}
                style={{ cursor: 'pointer', margin: '10px' }}
              >
                {translate('suggestions.refresh')}
              </button>
            }

            {expandSuggestionsDetails && getAiResponse &&
              // the tooltip is on a wrapper because a disabled button gets no mouse events, so its own
              // title would not show; pointer-events none lets the hover reach the wrapper
              <span
                style={{
                  display: 'inline-block',
                  margin: '10px',
                  cursor: canTranslateSelection ? 'pointer' : 'not-allowed',
                }}
              >
                <button
                  type='button'
                  title={translate('suggestions.translate_selection_tooltip')}
                  onClick={translateSelection}
                  disabled={!canTranslateSelection || !!translation?.translating}
                  style={{
                    cursor: canTranslateSelection ? 'pointer' : 'not-allowed',
                    pointerEvents: (!canTranslateSelection || translation?.translating) ? 'none' : undefined,
                  }}
                >
                  {translate('suggestions.translate_selection')}
                </button>
              </span>
            }

            <Dialog
              open={downloadModelsPromptOpen}
              onClose={() => handleDownloadModelsPrompt(false)}
            >
              <DialogTitle>{translate('suggestions.use_ai')}</DialogTitle>
              <DialogContent>
                {translate('suggestions.download_ai_model_prompt')}
              </DialogContent>
              <DialogActions>
                <button
                  type='button'
                  className='btn-second'
                  onClick={() => handleDownloadModelsPrompt(false)}
                >
                  {translate('suggestions.cancel')}
                </button>
                <button
                  type='button'
                  className='btn-prime'
                  onClick={() => handleDownloadModelsPrompt(true)}
                >
                  {translate('suggestions.download_ai_model')}
                </button>
              </DialogActions>
            </Dialog>

            <Dialog
              open={!!translation}
              onClose={closeTranslation}
              fullWidth
            >
              <DialogTitle>{translate('suggestions.translate_selection')}</DialogTitle>
              <DialogContent>
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  overflowWrap: 'anywhere',
                  whiteSpace: 'pre-wrap',
                }}>
                  <div>
                    <strong>{translate('suggestions.translate_selection_source')}</strong>{' '}
                    <TargetLanguageText
                      fontClassName={targetLanguageFontClassName}
                      fontSize={targetLanguageFontSize}
                      dir={targetLanguageDirection}
                    >
                      {translation?.selectionText}
                    </TargetLanguageText>
                  </div>
                  {translation?.translating &&
                    <div>{translate('suggestions.translating')}</div>
                  }
                  {translation && !translation.translating && translation.error &&
                    <div>{translate('suggestions.translate_error')}</div>
                  }
                  {translation && !translation.translating && !translation.error &&
                    <div>
                      <strong>{translate('suggestions.translate_selection_result')}</strong>{' '}
                      {translation.response}
                    </div>
                  }
                  {translation && !translation.translating && !translation.error &&
                    <div style={{ fontSize: 'smaller', color: '#757575' }}>
                      {translation.model && translate('suggestions.model_name', { model: translation.model }) + ' - '}
                      {translate('suggestions.elapsed', { seconds: translation.elapsedStr || '0' })}
                    </div>
                  }
                </div>
              </DialogContent>
              <DialogActions>
                <button
                  type='button'
                  className='btn-prime'
                  onClick={closeTranslation}
                >
                  {translate('suggestions.close')}
                </button>
              </DialogActions>
            </Dialog>
          </div>
        }
        {modeArea}
      </div>
    </div>
  );
};

CheckArea.propTypes = {
  tags: PropTypes.array.isRequired,
  mode: PropTypes.string.isRequired,
  targetLanguageFont: PropTypes.string,
  translate: PropTypes.func.isRequired,
  comment: PropTypes.string.isRequired,
  invalidated: PropTypes.bool.isRequired,
  verseText: PropTypes.string.isRequired,
  contextId: PropTypes.object.isRequired,
  selections: PropTypes.array.isRequired,
  bookDetails: PropTypes.object.isRequired,
  handleComment: PropTypes.func.isRequired,
  targetBible: PropTypes.object.isRequired,
  newSelections: PropTypes.array.isRequired,
  isVerseChanged: PropTypes.bool.isRequired,
  alignedGLText: PropTypes.string.isRequired,
  nothingToSelect: PropTypes.bool.isRequired,
  handleEditVerse: PropTypes.func.isRequired,
  openAlertDialog: PropTypes.func.isRequired,
  toolsSettings: PropTypes.object.isRequired,
  setToolSettings: PropTypes.func.isRequired,
  validateSelections: PropTypes.func.isRequired,
  handleTagsCheckbox: PropTypes.func.isRequired,
  checkIfVerseChanged: PropTypes.func.isRequired,
  maximumSelections: PropTypes.number.isRequired,
  unfilteredVerseText: PropTypes.string.isRequired,
  checkIfCommentChanged: PropTypes.func.isRequired,
  targetLanguageDetails: PropTypes.object.isRequired,
  changeSelectionsInLocalState: PropTypes.func.isRequired,
  getSuggestions: PropTypes.func,
  saveSettingsForChecking: PropTypes.func,
  readSettingsForChecking: PropTypes.func,
  getModelsForChecking: PropTypes.func,
  getLocalServerStatus: PropTypes.func,
  openDownloadModelsDialog: PropTypes.func,
  getAiResponse: PropTypes.func,
  gatewayLanguageCode: PropTypes.string,
  defaultAlgorithmCertainConfidence: PropTypes.number,
};

export default CheckArea;
