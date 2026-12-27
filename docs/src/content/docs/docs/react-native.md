---
title: Check React Native apps
description: "Replace a long ScrollView with a FlatList and read window dimensions inside a component."
configurations: [react-native]
---

Check component code and list rendering with ESLint.

## Render a list

If you call `orders.map(...)` directly inside `<ScrollView>`, `javascript/eslint` reports
`gspot/restricted-syntax`. The view creates every row at once. For a growing list, use `FlatList`.
This component expects orders with a unique string `id` and a `title`.

```jsx title="OrderList.jsx"
import { FlatList, Text } from 'react-native';

export function OrderList({ orders }) {
    return (
        <FlatList
            data={orders}
            keyExtractor={(order) => order.id}
            renderItem={({ item }) => <Text>{item.title}</Text>}
        />
    );
}
```

## Read the window size

Use `useWindowDimensions` in the component. A call to `Dimensions.get` at module load keeps the old
size when the user rotates the device.

The [React Native checks](/docs/reference/configurations/react-native/#eslint-syntax-checks) also cover
credential storage and touch controls. See [React](/docs/react/) for component and hook rules.
