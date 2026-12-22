import { useState, useCallback } from 'react';
import { isItemFamily, type ItemFamilyOrNone } from '../utils/briefingItems.ts';

interface UseCustomItemsProps {
  updateFormData: (path: string, value: any | ((prev: any) => any)) => void;
}

interface CustomItemConfig {
  temQuantidade?: boolean;
  temSelecao?: boolean;
  opcoesSelecao?: string[];
  temCaixaTexto?: boolean;
  /** Item 302 (Parte 4): família para o card "Eletros e mobiliário" — ausente ou 'nao' = "Não vai" (os itens de antes do Item 302) */
  familia?: ItemFamilyOrNone;
}

interface CustomItem {
  id: string;
  nome: string;
  ativo: boolean;
  quantidade: number;
  opcaoSelecionada: string;
  textoDetalhe: string;
  config: CustomItemConfig;
}

export const useCustomItems = ({ updateFormData }: UseCustomItemsProps) => {
  const [showAddItemForm, setShowAddItemForm] = useState<{ [key: string]: boolean }>({});
  const [newItemForm, setNewItemForm] = useState<{ [key: string]: any }>({});

  const generateId = useCallback(() => `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, []);

  const addCustomItem = useCallback((itemsPath: string) => {
    const formKey = itemsPath;
    const itemForm = newItemForm[formKey];

    if (!itemForm?.nome?.trim()) return;

    updateFormData(itemsPath, (currentItems: CustomItem[] = []) => {
      const newItem: CustomItem = {
        id: generateId(),
        nome: itemForm.nome.trim(),
        ativo: false,
        quantidade: 1,
        opcaoSelecionada: '',
        textoDetalhe: '',
        config: {
          temQuantidade: itemForm.temQuantidade || false,
          temSelecao: itemForm.temSelecao || false,
          opcoesSelecao: itemForm.temSelecao ? (itemForm.opcoesSelecao || '').split(',').map((opt: string) => opt.trim()).filter(Boolean) : [],
          temCaixaTexto: itemForm.temCaixaTexto || false,
          familia: isItemFamily(itemForm.familia) ? itemForm.familia : 'nao',
        },
      };
      return [...currentItems, newItem];
    });

    setNewItemForm(prev => ({
      ...prev,
      [formKey]: { nome: '', temQuantidade: false, temSelecao: false, opcoesSelecao: '', temCaixaTexto: false, familia: 'nao' }
    }));
    setShowAddItemForm(prev => ({ ...prev, [formKey]: false }));

  }, [newItemForm, updateFormData, generateId]);

  const removeCustomItem = useCallback((itemsPath: string, itemId: string) => {
    updateFormData(itemsPath, (currentItems: CustomItem[] = []) =>
      currentItems.filter(item => item.id !== itemId)
    );
  }, [updateFormData]);

  const updateCustomItem = useCallback((itemsPath: string, itemId: string, field: string, value: any) => {
    updateFormData(itemsPath, (currentItems: CustomItem[] = []) =>
      currentItems.map(item =>
        item.id === itemId ? { ...item, [field]: value } : item
      )
    );
  }, [updateFormData]);

  const toggleAddItemForm = useCallback((formKey: string) => {
    setShowAddItemForm(prev => ({ ...prev, [formKey]: !prev[formKey] }));
  }, []);

  const updateItemForm = useCallback((formKey: string, field: string, value: any) => {
    setNewItemForm(prev => ({
      ...prev,
      [formKey]: { ...(prev[formKey] || {}), [field]: value },
    }));
  }, []);

  // Item 271.25 (sobra 4): as funções de render (grade, botão, lista) saíram — o kit CustomItems renderiza com as
  // funções de dado deste hook.

  return {
    showAddItemForm,
    newItemForm,
    toggleAddItemForm,
    updateItemForm,
    addCustomItem,
    removeCustomItem,
    updateCustomItem,
  };
};