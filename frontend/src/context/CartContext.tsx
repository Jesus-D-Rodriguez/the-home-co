import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cartApi } from "../lib/api";
import type { Cart } from "../lib/types";
import { useAuth } from "./AuthContext";

interface CartContextValue {
  cart: Cart | null;
  itemCount: number;
  subtotalCents: number;
  loading: boolean;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  refresh: (options?: { silent?: boolean }) => Promise<void>;
  addItem: (productId: string, quantity?: number) => Promise<Cart>;
  updateQuantity: (itemId: string, quantity: number) => Promise<Cart>;
  removeItem: (itemId: string) => Promise<Cart>;
  clear: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      try {
        const next = await cartApi.get();
        setCart(next);
      } catch {
        setCart(null);
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (user) {
      void refresh({ silent: true });
    } else {
      setCart(null);
      setDrawerOpen(false);
    }
  }, [user, refresh]);

  const addItem = useCallback(
    async (productId: string, quantity = 1) => {
      const next = await cartApi.add(productId, quantity);
      setCart(next);
      return next;
    },
    [],
  );

  const updateQuantity = useCallback(async (itemId: string, quantity: number) => {
    const next = await cartApi.updateQuantity(itemId, quantity);
    setCart(next);
    return next;
  }, []);

  const removeItem = useCallback(async (itemId: string) => {
    const next = await cartApi.remove(itemId);
    setCart(next);
    return next;
  }, []);

  const clear = useCallback(async () => {
    const next = await cartApi.clear();
    setCart(next);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      itemCount: cart?.itemCount ?? 0,
      subtotalCents: cart?.subtotalCents ?? 0,
      loading,
      drawerOpen,
      openDrawer: () => setDrawerOpen(true),
      closeDrawer: () => setDrawerOpen(false),
      refresh,
      addItem,
      updateQuantity,
      removeItem,
      clear,
    }),
    [cart, loading, drawerOpen, refresh, addItem, updateQuantity, removeItem, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
